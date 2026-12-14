# Architecture

How Gipfelfenster works. The data sources and their licences are in [DATA-SOURCES.md](DATA-SOURCES.md), the increments in [ROADMAP.md](ROADMAP.md), the rules for changing code in [AGENTS.md](../AGENTS.md).

## Principles

- **Durable data → Postgres, expiring data → Redis, heavy computation → GitHub Actions, Vercel only serves.** Everything fits the free tiers (Vercel Hobby, Neon, Upstash, GitHub Actions); check the quotas before each increment.
- **The app measures, the user decides.** No built-in "good" or "bad": every criterion is checked against a limit the user sets.
- **Every displayed value has a source.**

## Stack

| Part | Choice |
|---|---|
| App | Next.js (App Router), TypeScript strict, Tailwind, Vercel Hobby (non-commercial) |
| Database | Neon Postgres with PostGIS and pg_trgm (Vercel Marketplace), Drizzle ORM |
| Cache, rate limits | Upstash Redis (Vercel Marketplace), `@upstash/ratelimit` |
| Heavy jobs | GitHub Actions: catalogue import (weekly), travel times (nightly, connection scan in TypeScript) |
| Schedules on Vercel | Vercel Cron (daily on Hobby): new Camptocamp outings |
| Map | MapLibre GL JS with swisstopo tiles |
| Quality | Vitest, Playwright with axe, ESLint, Prettier, knip, dependency-cruiser, lefthook, release-please |

## Code layers

Enforced by dependency-cruiser (`.dependency-cruiser.cjs`):

- `src/lib/`: pure logic: duration, timeline, criteria, grades, `Sourced<T>`, deep links, travel-row decoding, i18n.
- `src/server/`: `db/` (Drizzle schema and queries), `clients/` (Open-Meteo, SLF, OJP, Camptocamp; each with a timeout and a Redis cache), `search.ts` (orchestration), configuration from environment variables.
- `src/app/`: pages and API routes (`api/search`, `api/connection`, `api/cron/conditions`).
- `pipelines/`: jobs that run only in GitHub Actions.

## Request flow

```mermaid
flowchart LR
  U[Browser: form, list, map] -->|date, activity, limits| S[/api/search on Vercel/]
  S --> C[(Postgres: itineraries, legs, weather points)]
  S --> T[(Postgres: travel_rows for origin and date)]
  S --> R[(Redis cache)]
  R -. miss .-> W[Open-Meteo] & A[SLF bulletin]
  S -->|tours, timeline, criteria, sources, GeoJSON| U
  U -->|top 10, on demand| O[/api/connection → OJP/]
```

1. Filters in memory over the cached catalogue (activity, grade, ascent, duration).
2. Travel time from the origin's rows: arrival at the start stop, last usable return.
3. Timeline per tour: the time at each weather point.
4. Weather and bulletin from the cache or the API, then each criterion is checked against the user's limits.
5. Response: green and amber tours (ranked), plus the count of hidden ones and why.

Today there is no `/api/search` yet: the search lives in the URL (`src/lib/tour-search.ts`) and the server renders the fitting tours into the home page (`src/app/page.tsx`, `src/server/search.ts`). Header, footer, the privacy and legal pages and the light/dark switch follow UtoTouren's structure.

- **Caching, in three layers** (`src/server/search.ts`), so a search usually reads nothing:
  1. **Memory of the function instance** (`src/server/memo.ts`): the decoded tours of each activity for the current import, and the decoded travel rows per nightly version, origin and date. With Fluid compute one instance serves many requests, so a warm instance answers from here. The versions are rechecked every minute.
  2. **Next's data cache**, shared by all instances and kept across deployments: read only when an instance starts cold or a version changes. Vercel bills it per 8 KB read (Hobby: 500,000 reads and 10 GB a month) and skips entries over 2 MB, so the tours are cached in a compact form (`src/lib/catalogue/tour-pack.ts`, about 150 bytes per tour, about 600 KB for the ski tours) and the travel rows in their binary form, base64-encoded. The versions are rechecked here every 5 minutes.
  3. **The database**: read once per catalogue import and activity, and once per nightly version, origin and date (Neon's free plan allows 5 GB of transfer a month).

  Filtering, sorting and paging run in memory (`src/lib/catalogue/tour-filter.ts`), and each tour's day is planned from the rows (`src/lib/travel/tour-day.ts`). The CDN can't help the page itself (every filter combination is its own URL, rendered per request); it comes with `/api/search` (see the roadmap). The browser keeps only the user's filters (`localStorage`), never the catalogue.
- **Filters:** everything that narrows the list is a filter, in one form (`src/app/components/Filters.tsx`). At most four are always visible, the ones most people change per search: day, activity, travel time there and back, grade. Everything else sits behind "Erweiterte Filter", in titled sections (Tour: ascent, duration with the buffer beside it, hide unknown values; Zeiten: earliest departure, home by). A new filter goes there unless it is used more than one of the four. Settings that change a computed value sit with that value (the buffer next to the duration); the sort order is its own control. Values different from the default show as chips that remove them; defaults stay out of the URL.
- **Remembered filters:** every filter except the day is kept in the browser's `localStorage` (`src/app/components/useRememberedFilters.ts`) and restored on a visit whose URL sets none. The URL stays the search, so links keep working as sent. Nothing about the user is stored on the server.
- **Table:** columns grouped by the question they answer: the tour (title, start stop, round trip or traverse), "Anspruch" (grade, ascent, duration) and "Dein Tag" (leave home – home, travel time). Later conditions get one more group, not one column each. Each row opens the timeline and the SBB links; on phones also the hidden columns. Without travel times for the chosen day, the list shows without "Dein Tag" and says why.
- **No JavaScript:** the filters are a plain GET form with an apply button.

## Background jobs

```mermaid
flowchart LR
  G[GitHub Actions] -->|weekly| CI[Catalogue import: Camptocamp, GTFS stops]
  G -->|nightly| TT[Travel times: connection scan on GTFS, next 14 days]
  G -->|on main| M[Database migrations]
  V[Vercel Cron, daily] --> CO[New Camptocamp outings]
  CI --> PG[(Neon Postgres)]
  TT --> PG
  M --> PG
  CO --> PG
```

### Catalogue import

Weekly and on demand (`.github/workflows/catalogue-import.yml`, code in `pipelines/catalogue-import` and `src/server/catalogue/`):

1. Stops: the stations in the Swiss GTFS `stops.txt` replace `stops`. A stop's ID is its DiDok number, the same number the travel times use.
2. Routes: page through Camptocamp's list of Swiss ski and snowshoe routes, which carries each document's `version`. Fetch the full record only for routes that are new or have a higher version than in `source_records`; mark routes that left the list as withdrawn. No watermark is kept: a failed run is caught up by the next one. Camptocamp's change feed isn't used (worldwide, all document types, includes user names).
3. Editing an access waypoint probably doesn't change the route's version, so the first scheduled run of each month (and a manual run with `full`) fetches every route again. Requests go one at a time, one per second, with a user agent naming the project. Timeouts, 429 and server errors are retried after the wait `Retry-After` asks for (up to ten minutes), otherwise after 30 s and then 2 min; a run stops after 20 failures in a row.
4. Before a record is stored, its outings, images and every author or user field are dropped (personal data; outings may only be linked). `source_records` keeps the route's own facts and its waypoints.
5. All active records are mapped (`src/lib/catalogue/camptocamp.ts`), access points get their nearest stop within 2 km (PostGIS), and the run ends with a coverage report in the job summary ("X of N routes usable", by exclusion reason). `meta` records when the catalogue was last imported.

### Travel times (pipeline)

Nightly and on demand (`.github/workflows/travel-times.yml`, code in `pipelines/travel-times`, `src/server/travel/` and `src/lib/travel/`): download the current GTFS feed, stream it into flat arrays (only the trips running in the next 14 days and the night before), then for each date and origin compute the profiles to and from every trailhead stop (see "Travel times" below) and store them in `travel_rows` under a new version. The switch to the new version and the removal of the old one happen in one transaction, so the site never reads a half-written night. On a GitHub runner it takes about 6 minutes and under 1 GB of memory per origin. It opens a connection only to read the trailheads and to save, and holds none while it computes: Neon suspends an idle compute after 5 minutes and drops its connections.

## Data storage

### Data model

- `nodes`: access point, hut, summit, car park; with the nearest stop within 2 km and its distance.
- `legs`: route segment for one activity: kind (day tour now; approach, summit route, crossing, descent later), route type (round trip or traverse), grade as shown plus the original and a rank, elevation up and down, horizontal distances and how they were obtained, duration, highest point, aspects, source. Geometry comes with the map.
- `leg_access_points`: where a leg can start and end (see "Start and end").
- `itineraries`: what the UI calls a tour: number of days, start and end stop, aggregates. A day tour is an itinerary with one leg.
- `itinerary_legs`: day, order, overnight hut.
- `leg_weather_points`: points along a leg (access point, every 500 m of elevation, summit) with elevation, grid cell and offset from the start of the leg.
- `stops` (from GTFS), `source_records` (raw records as fetched: source, kind, ID, version, payload, fetched, withdrawn), `meta`.
- `travel_rows`: origin, date, direction (`out`, `back`), version → `bytea` with the journeys per trailhead stop (see "Travel times"). `meta.travel` names the version in use and the dates it covers.
- Later: `leg_links` (from merging sources).

Values are stored as plain columns; queries put them together as `Sourced` values, with the source and licence from `source` and the as-of time from the record's fetch time.

When more route sources arrive, they are matched at leg level: summits and huts first, then routes by start distance, line overlap, elevation, name and grade. IDs stay stable, manual decisions persist, and when sources disagree both values are shown.

### Migrations

- The schema lives in `src/server/db/schema.ts`. `npm run db:generate` writes versioned SQL to `drizzle/`; review it and commit it with the schema change. (The script sets the `react-server` condition, because the schema imports `server-only`.)
- The first migration enables PostGIS and pg_trgm. drizzle-kit 0.31 drops the SRID of PostGIS columns, so migrations that add one set `geometry(Point, 4326)` by hand; CI checks it.
- CI (`migrations` job) checks that the committed migrations match the schema and applies them all from scratch to a `postgis/postgis` service container.
- Production is migrated by `release.yml` on every push to `main` after the checks pass (`npm run db:migrate` with the `DATABASE_URL` secret, the unpooled Neon address), and a release deploys only after that. Never from the Vercel build, never with `drizzle-kit push`.
- Each PR gets its own Neon branch, `preview/pr-<number>`, created by CI (`ci.yml`, `preview-database`): a copy of production at the time the branch was created, with the PR's migrations applied. The preview deployment connects to it instead of production, so a PR that changes the schema never touches production data. `.github/workflows/preview-cleanup.yml` deletes the branch when the PR is closed. Later imports to production don't reach an existing branch.
- Breaking changes in two steps: expand, deploy, contract.
- The Python pipelines write data only; they never change the schema.

## External sources

Which source provides what, its access and licence: [DATA-SOURCES.md](DATA-SOURCES.md). When they are contacted:

| Source | Contacted by | When |
|---|---|---|
| Camptocamp routes, GTFS stops | Catalogue import (GitHub Actions) | Weekly and on demand |
| GTFS timetable | Travel-time pipeline (GitHub Actions) | Nightly |
| Open-Meteo, SLF bulletin | `api/search` (Vercel) | On a cache miss, cached per grid cell or until the next bulletin |
| OJP live connections | `api/connection` (Vercel) | On demand for the top 10, cached and rate-limited |
| Camptocamp outings | `api/cron/conditions` (Vercel Cron) | Daily |

Tests and builds never contact a source: `fetch` is mocked and fixtures are saved and anonymised.

## API endpoints

Planned; each comes with its increment.

| Endpoint | Access | What it does | Increment |
|---|---|---|---|
| `GET /api/search` | Public, rate-limited | Tours for a date, activity and limits, with timeline, criteria and sources, as JSON | With the map (8) or the MCP endpoint, whichever comes first; until then the page renders on the server |
| `GET /api/connection` | Public, rate-limited | Live connection for one tour (OJP) | 2 |
| `GET /api/cron/conditions` | Vercel Cron secret | Fetches new Camptocamp outings | 5 |

## Environment variables

Values live in Vercel and GitHub, never in the repo. Local development needs none (`npm run dev:sample`, see CONTRIBUTING.md).

| Variable | Where | Description |
|---|---|---|
| `DATABASE_URL` | Vercel: set by the Neon integration. GitHub: secret, set by hand | Postgres connection. In Vercel the pooled address, for the app; in GitHub the unpooled (direct) address, for migrations and pipelines |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Vercel: set by the Upstash integration | Redis for the cache and rate limits |
| `VERCEL_TOKEN` (secret), `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (variables) | GitHub | Deployments from GitHub Actions |
| `NEON_API_KEY` (secret), `NEON_PROJECT_ID` (variable) | GitHub | Creating and deleting each PR's Neon branch |
| `RELEASE_APP_PRIVATE_KEY` (secret), `RELEASE_APP_ID` (variable) | GitHub | The release GitHub App, whose token release-please uses so the release PR's checks run without approval |

The Neon integration also adds `DATABASE_URL_UNPOOLED` and `PG*` and `POSTGRES_*` variables, and the Upstash integration `KV_URL`, `REDIS_URL` and a read-only token; the app doesn't use them.

## Source links

Every displayed value is a `Sourced<T>`: value, source name and URL, as-of time, licence, and method (stated, parsed, calculated). The UI shows a source link and the age next to each value; credits required by licences come from the same field and are listed in the footer. Links are plain links: nothing is sent to a third party until the user clicks.

| Value | Link |
|---|---|
| Route, duration, grade | Camptocamp route |
| Train | SBB timetable deep link (there and back) |
| Weather | MeteoSwiss local forecast for the nearest place, plus the model used |
| Avalanche danger | SLF bulletin |
| Conditions | Camptocamp outing |
| Position | map.geo.admin.ch |

## Travel times

Computed every night in GitHub Actions for the next 14 dates, from each origin to every stop where a tour starts or ends, and back. The code is pure logic in `src/lib/travel/`; the pipeline only loads the timetable and stores the results.

- **Method:** the Connection Scan Algorithm (Dibbelt, Pajor, Strasser, Wagner) over the Swiss GTFS feed (`scan.ts`). It gives exact departure and arrival times, which the timeline and the SBB links need. r5py, planned at first, gives durations per time slot instead.
- **Changes and walks:** staying on the same trip needs no change time. Changing vehicles at a stop takes the feed's minimum change time (`transfers.txt`), otherwise 2 minutes. Stops close together, such as a station and its bus stop, are joined by short walks.
- **Profiles:** for each moment someone can leave the origin, the earliest arrival at every stop; for each moment someone can arrive home, the latest departure from every stop (`profile.ts`). Per stop and direction, only Pareto-optimal connections are kept: none leaves later and arrives no later. A 04:30 that waits an hour to arrive with the 05:40 is dropped.
- **Choosing a connection** (`choose.ts`): way there, the earliest arrival among departures at or after the user's earliest departure; way home, the earliest arrival home among departures after the tour ends. Then, within 15 minutes of that earliest arrival, the connection that leaves latest wins, so leaving an hour sooner to arrive 5 minutes earlier never does. The tolerance is measured from the earliest arrival, so it can't creep.
- **Origin:** Zürich HB (`src/lib/travel/origins.ts`), a neutral starting point for the public site. Every function takes the origin as a parameter; user-chosen home stations come later as more origins (ROADMAP.md, "Your own home station").
- **Storage:** one `bytea` per origin, date and direction in `travel_rows`, with the journeys per stop as departure and arrival minutes (`rows.ts`). Each night's rows get a new version, switched in one transaction; the previous night's rows stay until the next run, because the page caches the live version number for 5 minutes.

### Scaling to many origins

One scan covers one origin and every trailhead at once, for every departure time. So the cost grows with the number of origins, not with destinations or combinations: about 6 minutes of GitHub Actions and 7 MB of storage per origin for 14 days (twice that while the previous night is kept). Every Swiss stop as an origin (about 25,000) is out of reach; user-chosen home stations go through hubs (ROADMAP.md, increment 6):

- **Two segments, not chains:** a hub's stored profile already contains every change after the hub (Zürich HB → Bern → Meiringen is one stored journey). A user's way there is home → hub (live, OJP, cached) plus hub → trailhead (stored); the way back is trailhead → hub (stored) plus hub → home (OJP).
- **Joining at the hub:** the first stored journey that leaves the hub after the arrival plus the change time. That is exact whenever the best route passes the hub.
- **When it doesn't:** the best route can bypass the hub (a direct S-Bahn from Oerlikon, say). Trying the 2–3 nearest hubs and keeping the best covers that. About 50 hubs (Zürich HB, Oerlikon, Winterthur, Bern, Luzern, Arth-Goldau, Chur, Landquart, Sargans, Spiez, Interlaken Ost, Brig, Visp, Lausanne, …) take about 350 MB, 700 MB with the previous night kept.
- **Ready in the code:** the day planner takes journeys as input (`planDay`), so a shifted access leg needs no rewrite.

## Timeline

- A leg that starts at a stop starts at the arrival of the chosen connection there (see "Travel times"), plus 10 minutes.
- A leg that starts at a hut (later increments) starts at the time stated in the source, or at a default per activity and season worked out backwards from a target summit time (high tours: summit around 08:00–10:00, start between 01:00 and 06:00; spring ski tours: summit around 10:00–11:00). The user can override it.
- Each weather point gets the start time plus its share of the ascent or descent, plus 10 % for breaks.
- The end of the tour gives the train home (see "Travel times"); the tour fits if you're home by the chosen time. The timeline also says how many later connections still get you home in time.
- Display (`src/app/components/TourTable.tsx`): "Abfahrt Zürich HB 06:30 → an Gruebe 09:00 · Start 09:10 · Gipfel ca. 14:10 · zurück an der Haltestelle 16:10 · Rückfahrt Gruebe 17:00 → an Zürich HB 19:30 (noch 5 weitere heute)", with a warning when no later connection is left. A tour without a known duration shows only the way there.

## Duration

Camptocamp gives no duration in hours, so durations are calculated (`src/lib/duration.ts`) and labelled as such, with Werner Munter's time formula as taught by the SAC (*Bergsport Winter*):

- 1 km of horizontal distance and 100 m of ascent or descent are one unit each. Ascent and descent are each their units divided by a rate in units per hour, then added.
- Rates, fixed for everyone: ski tours 4 up, 10 down (usual descent range 8–10); snowshoe tours 3 up, 5 down (usual descent range 4–5). The user adjusts for their pace with the buffer (0–50 %, in steps of 10). The import stores ascent, descent and horizontal distances, so durations can be recalculated if the rates change.
- Horizontal distance: Camptocamp's `route_length`, split evenly between ascent and descent; otherwise the straight line from the access point to the route's highest waypoint (summit or hut) and on to the end, a lower bound. Without either, only the elevation counts.
- The result is moving time without breaks. For the "fits the day" check, the user's buffer is added (chosen in the search form, default 20 %) to cover breaks, transitions and conditions, and the result is rounded up to the next half hour, the precision the formula deserves. The filter uses the same rounded value.
- A route without an ascent has an unknown duration; the duration filter lets the user include or hide those tours.
- Stated durations from better sources take precedence when they come.

## Grades

Each tour keeps the source's original grade next to the one shown (`src/lib/grades.ts`):

- **Ski tours:** Camptocamp's overall grade (`labande_global_rating`, French alpine scale) is shown on the SAC ski scale, which has the same steps: F = L, PD = WS, AD = ZS, D = S, TD = SS, ED = AS, ED4 and above = EX, with "-" and "+" kept. Marked "parsed".
- **Snowshoe tours:** Camptocamp's R1–R5 shown on the SAC snowshoe scale as WT1–WT5 (R1 = WT1 and so on; WT6 doesn't occur). Marked "parsed".
- A tour without a grade is still listed; the grade filter decides whether it is shown.

## Start and end

Camptocamp doesn't link routes to stops, so the start and end come from the route's access waypoints (`src/lib/catalogue/camptocamp.ts`):

- **Round trip** (out and back, or a loop; also a route that can be done either way, and a route without a type): it starts and ends at the same access point, so the end stop is the start stop.
- **Traverse:** it ends at another access point. Camptocamp doesn't say which one is the start, so the day is planned in both directions and the one that gets you home earliest counts.
- A traverse with a single access point (the other end is a hut or unknown), a route without an access point (it usually starts at a hut) and a multi-day route aren't day tours: the import leaves them out and counts them by reason. Their raw records stay in `source_records` for hut tours later.
- The travel-time filter uses the whole journey: home to the start stop plus the end stop back home.

## Go/no-go criteria

Each criterion (in `src/lib/criteria.ts`) applies to certain activities, measures the worst value over the hours and points of the tour's timeline (as a `Sourced` value), and compares it with the user's limit:

- **Red:** limit exceeded. The tour is hidden; the page shows how many were hidden and why ("8 hidden: wind (5), precipitation (3)"), with a "show anyway" switch.
- **Amber:** within 20 % of the limit, or the forecast is uncertain (more than 5 days ahead: never red). Shown with a warning.
- **Green:** ranked by the margin to the limits.

Limits are filters like the others (see "Request flow"): set behind "Erweiterte Filter" unless used more than one of the four always visible, kept in the URL and remembered in `localStorage`.

| Criterion | Default ski / snowshoe | Default hiking (summer) |
|---|---|---|
| Avalanche danger at the route's elevation and aspect | max 2 | n/a |
| Rain during the tour (falling snow counts as visibility) | max 0.5 mm/h | max 0.5 mm/h |
| Thunderstorm risk | none | none |
| Gusts at the highest point | max 60 km/h | max 50 km/h |
| Wind chill at the highest point | min −20 °C | min −5 °C |
| Summit visibility | off (optional) | off |
| Fresh snow over 72 h | off (optional minimum or maximum) | max 10 cm on the route |
| Overnight refreeze (spring ski tours) | off (optional) | n/a |
| Minimum snow depth at the lowest point | ski 40 cm, snowshoe 25 cm | n/a |
| Carrying skis or snowshoes | up to 200 m of elevation above the start | n/a |

Snow depth: the snow is usually thinnest at the lowest point and on south-facing slopes, so it is checked at the start and at each weather point on the ascent. "Skis on from" is the lowest point with enough snow; if that is higher than the carrying limit, the tour is red, otherwise amber ("carry skis approx. 150 m"). Model snow depth comes first (increment 3); measured values from the nearest station at a similar elevation are added in increment 5, and when model and measurement disagree, the lower value counts and the result is amber.

The tour details show the hourly values along the timeline, so every decision can be traced.

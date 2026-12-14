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
| Heavy jobs | GitHub Actions: Camptocamp import (weekly), travel times (nightly, connection scan in TypeScript) |
| Schedules on Vercel | Vercel Cron (daily on Hobby): new Camptocamp outings |
| Map | MapLibre GL JS with swisstopo tiles |
| Quality | Vitest, Playwright with axe, ESLint, Prettier, knip, dependency-cruiser, lefthook, release-please |

## Code layers

Enforced by dependency-cruiser (`.dependency-cruiser.cjs`):

- `src/lib/`: pure logic: travel time per tour, criteria, grades, `Sourced<T>`, deep links, travel-row decoding, i18n.
- `src/server/`: `db/` (Drizzle schema and queries), `clients/` (Open-Meteo, SLF, OJP; each with a timeout and a Redis cache), `search.ts` (orchestration), configuration from environment variables.
- `src/app/`: pages and API routes (`api/search`, `api/connection`, `api/cron/conditions`).
- `pipelines/`: jobs that run only in GitHub Actions.

Within `src/lib/` and `src/server/`, code is named by where data comes from and what it becomes:

- **`sources/<source>/`:** everything that knows one source's format: Camptocamp's client, record trimming, import plan and mapping (`src/lib/sources/camptocamp/`, `src/server/sources/camptocamp/`), the GTFS stops (`src/lib/sources/gtfs/`). A new source (swissTLM3D, OSM) gets its own folder, its own `pipelines/import-<source>/` and its own `.github/workflows/import-<source>.yml`, and writes `source_records` and legs like Camptocamp does.
- **`tours/`:** what doesn't depend on a source: the tour types (`src/lib/tours/tour.ts`), filtering, the cached form and the result list (`src/lib/tours/`), loading tours from the database and the sample tours (`src/server/tours/`). Code here never imports from `sources/`; sources map to its types.
- **`travel/`:** travel times, from the GTFS timetable.

## Request flow

```mermaid
flowchart LR
  U[Browser: form, list, map] -->|date, activity, limits| S[/api/search on Vercel/]
  S --> C[(Postgres: itineraries, legs, weather points)]
  S --> T[(Postgres: travel_rows for origin and date)]
  S --> R[(Redis cache)]
  R -. miss .-> W[Open-Meteo] & A[SLF bulletin]
  S -->|tours, travel time, criteria, sources, GeoJSON| U
  U -->|top 10, on demand| O[/api/connection → OJP/]
```

1. Filters in memory over the cached tours (activity, grade, route type, ascent).
2. Travel time from the origin's rows (see "Travel time per tour").
3. Conditions over a fixed daytime window (08–16) at the tour's weather points: the app doesn't estimate when you are where (see "No durations").
4. Weather and bulletin from the cache or the API, then each criterion is checked against the user's limits.
5. Response: green and amber tours (ranked), plus the count of hidden ones and why.

Today there is no `/api/search` yet: the search lives in the URL (`src/lib/tour-search.ts`) and the server renders the first page of the fitting tours into the home page (`src/app/page.tsx`, `src/server/search.ts`). "Mehr anzeigen" appends the next 20 from `GET /api/tours` (`src/app/api/tours/route.ts`), the same search answered from the same memory and cache. Header, footer, the privacy and legal pages and the light/dark switch follow UtoTouren's structure.

- **Caching, in three layers** (`src/server/search.ts`), so a search usually reads nothing:
  1. **Memory of the function instance** (`src/server/memo.ts`): the decoded tours of each activity for the current import, and the decoded travel rows per nightly version, origin and date. With Fluid compute one instance serves many requests, so a warm instance answers from here. The versions are rechecked every minute.
  2. **Next's data cache**, shared by all instances and kept across deployments: read only when an instance starts cold or a version changes. Vercel bills it per 8 KB read (Hobby: 500,000 reads and 10 GB a month) and skips entries over 2 MB, so the tours are cached in a compact form (`src/lib/tours/pack.ts`, about 120 bytes per tour, about 500 KB for the ski tours) and the travel rows in their binary form, base64-encoded. The versions are rechecked here every 5 minutes.
  3. **The database**: read once per Camptocamp import and activity, and once per nightly version, origin and date (Neon's free plan allows 5 GB of transfer a month).

  Filtering, sorting and paging run in memory (`src/lib/tours/filter.ts`), and each tour's travel time comes from the rows (`src/lib/travel/tour-day.ts`). The CDN can't help the page itself (every filter combination is its own URL, rendered per request); it comes with `/api/search` (see the roadmap). The browser keeps only the user's filters (`localStorage`), never the tours.
- **Filters:** everything that narrows the list is a filter, in one form (`src/app/components/Filters.tsx`), laid out like UtoTouren's: a "Filter" button with the count of active filters collapses the panel. At most four are always visible, the ones most people change per search: date, activity, travel time there and back, grade. Everything else sits behind "Erweiterte Filter", in the same rows (route type, ascent, minimum weather and conditions, show tours with missing values). Filters with a strong default ("Gut" for weather and conditions) count as set only when loosened. A filter's title can carry a short note in a tooltip, with a link to "So rechnet Gipfelfenster". A new filter goes there unless it is used more than one of the four. Tours with a missing value the search filters on are hidden by default. Sorting isn't a filter: from sm up each column head sorts by its column and a second click reverses the order (`aria-sort` on the head); on phones, where the heads are hidden, a column choice and an order button sit above the list (`src/app/components/TourSort.tsx`). Unknown values come last either way; without travel times for the day, the list is sorted by name. Values different from the default show as chips that remove them; defaults stay out of the URL, and parameters the app no longer has are ignored.
- **Remembered filters:** every filter except the day is kept in the browser's `localStorage` (`src/app/components/useRememberedFilters.ts`) and restored on a visit whose URL sets none. The URL stays the search, so links keep working as sent. Nothing about the user is stored on the server.
- **Table:** like UtoTouren's: route type (icon), title (linked to Camptocamp), grade, ascent, descent, highest point, travel time, weather and conditions. No stops and no durations. On phones each row shows only the title, and the chevron opens the other values; from sm up there is no fold-out, as in UtoTouren. The two journeys the travel time adds up (departure and arrival only: the nightly rows don't keep the changes in between) show in a tooltip on the travel time from sm up, and in the fold-out on phones. Each journey says whether it is the earliest there (latest back) that counts, or how many slower ones arrive earlier (leave later), so the user sees how much room the day has. Without travel times for the chosen day, the list shows without them and says why. "Mehr anzeigen" adds 20 at a time, with no cap.
- **JavaScript:** the controls use it, as in UtoTouren (the Filter and Erweiterte Filter toggles, the switch for missing values, the travel-time tooltip, appending rows). The first page of results still renders on the server, so the list shows before the scripts load.

## Background jobs

```mermaid
flowchart LR
  G[GitHub Actions] -->|weekly| CI[Camptocamp import: routes, GTFS stops]
  G -->|nightly| TT[Travel times: connection scan on GTFS, next 14 days]
  G -->|twice a day| W[Weather: MeteoSwiss forecast via Open-Meteo, next 5 days]
  G -->|on main| M[Database migrations]
  V[Vercel Cron, daily] --> CO[New Camptocamp outings]
  CI --> PG[(Neon Postgres)]
  TT --> PG
  W --> PG
  M --> PG
  CO --> PG
```

### Camptocamp import

Weekly and on demand (`.github/workflows/import-camptocamp.yml`, code in `pipelines/import-camptocamp` and `src/server/sources/camptocamp/`):

1. Stops: the stations in the Swiss GTFS `stops.txt` replace `stops`. A stop's ID is its DiDok number, the same number the travel times use.
2. Routes: page through Camptocamp's list of Swiss ski and snowshoe routes, which carries each document's `version`. Fetch the full record only for routes that are new or have a higher version than in `source_records`; mark routes that left the list as withdrawn. No watermark is kept: a failed run is caught up by the next one. Camptocamp's change feed isn't used (worldwide, all document types, includes user names).
3. Editing an access waypoint probably doesn't change the route's version, so the first scheduled run of each month (and a manual run with `full`) fetches every route again. Requests go one at a time, one per second, with a user agent naming the project. Timeouts, 429 and server errors are retried after the wait `Retry-After` asks for (up to ten minutes), otherwise after 30 s and then 2 min; a run stops after 20 failures in a row.
4. Before a record is stored, its outings, images and every author or user field are dropped (personal data; outings may only be linked). `source_records` keeps the route's own facts and its waypoints.
5. All active records are mapped (`src/lib/sources/camptocamp/route.ts`): access points get their nearest stop within 2 km (PostGIS); summits and passes linked to the route are kept as weather points (huts and other waypoint types are often only near the route, so they aren't). The run ends with a coverage report in the job summary ("X of N routes usable", by exclusion reason). `meta.tours` records when the tours were last imported; the page's cache is keyed by it.
6. Localities: each access point gets the nearest locality from swisstopo's directory (`src/lib/sources/swisstopo-localities/`) and the matching MeteoSwiss local forecast page (`src/lib/sources/meteoswiss/forecast-page.ts`). MeteoSwiss names a few localities its own way, so each page is checked with one HEAD request (one per second) before the weather details link it; a page is checked again when its locality changes or after 180 days (`src/server/sources/swisstopo-localities/assign.ts`).

### Travel times (pipeline)

Nightly and on demand (`.github/workflows/travel-times.yml`, code in `pipelines/travel-times`, `src/server/travel/` and `src/lib/travel/`): download the current GTFS feed, stream it into flat arrays (only the trips running in the next 14 days and the night before), then for each date and origin compute the profiles to and from every trailhead stop (see "Travel times" below) and store them in `travel_rows` under a new version. The switch to the new version and the removal of the old one happen in one transaction, so the site never reads a half-written night. On a GitHub runner it takes about 6 minutes and under 1 GB of memory per origin. It opens a connection only to read the trailheads and to save, and holds none while it computes: Neon suspends an idle compute after 5 minutes and drops its connections.

### Weather (pipeline)

Twice a day, after new MeteoSwiss model runs, and on demand (`.github/workflows/weather.yml`, code in `pipelines/weather`, `src/server/weather/`, `src/lib/weather/` and `src/server/sources/open-meteo/`):

1. Points: every access point, summit and pass of a leg (`leg_access_points`, `leg_points`), snapped to 0.01° and 50 m of elevation, so tours sharing a car park or a summit share a point (`src/lib/weather/points.ts`). A run stops before calling Open-Meteo when there are more than 4,500 points, under half of the free daily limit, since it runs twice a day.
2. Fetch: Open-Meteo's forecast with MeteoSwiss's models (`meteoswiss_icon_seamless`: ICON-CH1, then ICON-CH2, up to about 5 days), hourly, at each point's elevation; the 2 days before for fresh snow. 50 points per request, 6 s apart (Open-Meteo allows 600 points a minute), retried like the Camptocamp client.
3. Per point and day (`src/lib/weather/day.ts`), over each activity's window (`src/lib/activities.ts`; ski and snowshoe 08–16, halves 08–12 and 12–16, Swiss time): for each half the most severe weather code, the precipitation, the strongest gust and the lowest wind chill; the snow depth at the window's start and the snowfall in the 48 hours before it. A day with a missing hour in the window has no value.
4. Store: one row per date and window in `weather_days`, with the values of every point, under a new version, switched in `meta.weather` in one transaction like the travel times.

The page combines a tour's points when it reads them (`src/lib/weather/tour.ts`), so the pipeline doesn't depend on how tours are filtered or rated.

## Data storage

### Data model

- `nodes`: access point, hut, summit, pass, car park; access points with the nearest stop within 2 km and its distance, and their locality with its MeteoSwiss forecast page (and whether that page exists).
- `legs`: route segment for one activity: kind (day tour now; approach, summit route, crossing, descent later), route type (round trip or traverse), grade as shown plus the original and a rank, elevation up and down, horizontal distances and how they were obtained, highest point, aspects, source. Geometry comes with the map.
- `leg_access_points`: where a leg can start and end (see "Start and end").
- `itineraries`: what the UI calls a tour: number of days, start and end stop, aggregates. A day tour is an itinerary with one leg.
- `itinerary_legs`: day, order, overnight hut.
- `leg_points`: the summits and passes of a leg; with its access points, they are where the weather and snow are checked.
- `stops` (from GTFS), `source_records` (raw records as fetched: source, kind, ID, version, payload, fetched, withdrawn), `meta`.
- `travel_rows`: origin, date, direction (`out`, `back`), version → `bytea` with the journeys per trailhead stop (see "Travel times"). `meta.travel` names the version in use and the dates it covers.
- `weather_days`: version, date, window → JSON with the 10 values of each weather point (node). `meta.weather` names the version in use, when it was computed and the dates it covers.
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
| Camptocamp routes, GTFS stops | Camptocamp import (GitHub Actions) | Weekly and on demand |
| GTFS timetable | Travel-time pipeline (GitHub Actions) | Nightly |
| Open-Meteo (MeteoSwiss forecast) | Weather pipeline (GitHub Actions) | Twice a day |
| MeteoSwiss local forecast pages | Camptocamp import (GitHub Actions) | One HEAD request per new locality, again after 180 days |
| SLF bulletin | Planned with increment 4 | |
| OJP live connections | `api/connection` (Vercel) | On demand for the top 10, cached and rate-limited |
| Camptocamp outings | `api/cron/conditions` (Vercel Cron) | Daily |

Tests and builds never contact a source: `fetch` is mocked and fixtures are saved and anonymised.

## API endpoints

Each comes with its increment.

| Endpoint | Access | What it does | Increment |
|---|---|---|---|
| `GET /api/tours` | Public | One page of the home page's results, for "Mehr anzeigen"; answered from memory and the data cache, no third-party API | Done (2) |
| `GET /api/search` | Public, rate-limited | Tours for a date, activity and limits, with travel time, criteria and sources, as JSON | With the map (8) or the MCP endpoint, whichever comes first; until then the page renders on the server |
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
| Route, grade | Camptocamp route |
| Travel time | Timetable from opentransportdata.swiss (calculated) |
| Weather | MeteoSwiss local forecast for the nearest place, plus the model used |
| Avalanche danger | SLF bulletin |
| Conditions | Camptocamp outing |
| Position | map.geo.admin.ch |

## Travel times

Computed every night in GitHub Actions for the next 14 dates, from each origin to every stop where a tour starts or ends, and back. The code is pure logic in `src/lib/travel/`; the pipeline only loads the timetable and stores the results.

- **Method:** the Connection Scan Algorithm (Dibbelt, Pajor, Strasser, Wagner) over the Swiss GTFS feed (`scan.ts`). It gives exact departure and arrival times, so the page can show the journeys there and back. r5py, planned at first, gives durations per time slot instead.
- **Changes and walks:** staying on the same trip needs no change time. Changing vehicles at a stop takes the feed's minimum change time (`transfers.txt`), otherwise 2 minutes. Stops close together, such as a station and its bus stop, are joined by short walks.
- **Profiles:** for each moment someone can leave the origin, the earliest arrival at every stop; for each moment someone can arrive home, the latest departure from every stop (`profile.ts`). Per stop and direction, only Pareto-optimal connections are kept: none leaves later and arrives no later. A 04:30 that waits an hour to arrive with the 05:40 is dropped.
- **Choosing a connection:** see "Travel time per tour": the shortest journey there arriving by 12:00, the shortest back leaving between 14:00 and 30 minutes after sunset.
- **Origin:** Zürich HB (`src/lib/travel/origins.ts`), a neutral starting point for the public site. Every function takes the origin as a parameter; user-chosen home stations come later as more origins (ROADMAP.md, "Your own home station").
- **Storage:** one `bytea` per origin, date and direction in `travel_rows`, with the journeys per stop as departure and arrival minutes (`rows.ts`). Each night's rows get a new version, switched in one transaction; the previous night's rows stay until the next run, because the page caches the live version number for 5 minutes.

### Scaling to many origins

One scan covers one origin and every trailhead at once, for every departure time. So the cost grows with the number of origins, not with destinations or combinations: about 6 minutes of GitHub Actions and 7 MB of storage per origin for 14 days (twice that while the previous night is kept). Every Swiss stop as an origin (about 25,000) is out of reach; user-chosen home stations go through hubs (ROADMAP.md, increment 6):

- **Two segments, not chains:** a hub's stored profile already contains every change after the hub (Zürich HB → Bern → Meiringen is one stored journey). A user's way there is home → hub (live, OJP, cached) plus hub → trailhead (stored); the way back is trailhead → hub (stored) plus hub → home (OJP).
- **Joining at the hub:** the first stored journey that leaves the hub after the arrival plus the change time. That is exact whenever the best route passes the hub.
- **When it doesn't:** the best route can bypass the hub (a direct S-Bahn from Oerlikon, say). Trying the 2–3 nearest hubs and keeping the best covers that. About 50 hubs (Zürich HB, Oerlikon, Winterthur, Bern, Luzern, Arth-Goldau, Chur, Landquart, Sargans, Spiez, Interlaken Ost, Brig, Visp, Lausanne, …) take about 350 MB, 700 MB with the previous night kept.
- **Ready in the code:** the travel time takes journeys as input (`tourTravel`), so a shifted access leg needs no rewrite.

## Travel time per tour

`src/lib/travel/tour-day.ts`, from the stored journeys of the chosen day, with the bounds from the activity profile (`src/lib/activities.ts`):

- **There:** the shortest journey to the start stop among those arriving by 12:00. **Back:** the shortest journey from the end stop among those leaving between 14:00 and 30 minutes after sunset at the tour's end (civil twilight) that get home that night. The travel time is the two added up; the travel-time filter and the default sort use it.
- **Shortest, not earliest or latest:** the earliest arrival can mean a night train or an hour's wait; the shortest journey skips those. Among equally short journeys, the earliest there and the latest back, so the day keeps the most time between them. The two bounds only decide which connections count, not when to go. The way back counts from 14:00: a way back around noon is one hardly anybody takes after a tour, and when it is faster than the afternoon ones it would make the travel time too short. It counts until shortly after sunset because a tour is walked in daylight: in December that is about 17:10, in June about 22:00.
- **Sunset** (`src/lib/sun.ts`) is calculated from the date and the end's access point with NOAA's solar equations, to about a minute, not fetched: it covers every day the travel times do.
- **A tour fits the day** when both exist. The page shows those two journeys, so the user can judge whether the tour fits between them.

## Decisions for later increments

Recorded now, so that the next increments don't need a refactor:

- **Conditions are computed ahead, like travel times** (increments 3–5): a GitHub Action computes weather, avalanche and snow values for every tour a few times a day and stores them per tour and day. The page reads them like the travel rows, from memory and the data cache, and never calls Open-Meteo, SLF or MeteoSwiss per search. The few live calls left (the OJP check, later) stay cache-first and rate-limited.
- **Own IDs, legs from several sources** (schema in increment 7): tours and legs keep stable IDs of their own, independent of any source, for links, the map and the MCP endpoint. A `leg_links` table records which source records a leg came from; for each field, an order of precedence says which source wins, and where sources disagree both values are shown.
- **Activity profiles** (`src/lib/activities.ts`, started with the travel bounds; filled further with weather limits in increment 3 and hiking in increment 7): one profile per activity holds what differs between activities: travel bounds, grade scale, default filters, weather limits and whether avalanche danger applies. Code asks the profile instead of checking for "skitouring" or "snowshoeing".
- **Licence and attribution of published data** (with `/api/search` and the MCP endpoint): every response states its sources and their licences (Camptocamp CC BY-SA, OSM ODbL, swisstopo) and links each tour to its source. A database derived from OSM or Camptocamp that is published is shared alike. Camptocamp outings are never published, only linked.

## No durations

The app doesn't estimate how long a tour takes. A calculated duration would be trusted as if it were measured, and turning it into a plan (leave, summit, back) would make the app a planner. It narrows the choice; the user judges whether they make the last journey home. Camptocamp's `calculated_duration` (see DATA-SOURCES.md) isn't shown either, for the same reason. The import no longer writes `legs.duration_min`; the column is dropped in a later migration.

## Grades

Each tour keeps the source's original grade next to the one shown (`src/lib/grades.ts`):

- **Ski tours:** Camptocamp's overall grade (`labande_global_rating`, French alpine scale) is shown on the SAC ski scale, which has the same steps: F = L, PD = WS, AD = ZS, D = S, TD = SS, ED = AS, ED4 and above = EX, with "-" and "+" kept. Marked "parsed".
- **Snowshoe tours:** Camptocamp's R1–R5 shown on the SAC snowshoe scale as WT1–WT5 (R1 = WT1 and so on; WT6 doesn't occur). Marked "parsed".
- A tour without a grade is still listed; the grade filter decides whether it is shown.

## Start and end

Camptocamp doesn't link routes to stops, so the start and end come from the route's access waypoints (`src/lib/sources/camptocamp/route.ts`):

- **Round trip** (out and back, or a loop; also a route that can be done either way, and a route without a type): it starts and ends at the same access point, so the end stop is the start stop.
- **Traverse:** it ends at another access point. Camptocamp doesn't say which one is the start, so both directions are tried and the shorter travel time counts.
- A traverse with a single access point (the other end is a hut or unknown), a route without an access point (it usually starts at a hut) and a multi-day route aren't day tours: the import leaves them out and counts them by reason. Their raw records stay in `source_records` for hut tours later.
- The travel-time filter uses the whole journey: home to the start stop plus the end stop back home.

## Go/no-go criteria

What exists now is a lean version of this: two ratings per tour and day, each Gut / Mittel / Schlecht, from the forecast at the tour's access points, summits and passes over the activity's window (thresholds in `src/lib/activities.ts`, explained on the page "So rechnet Gipfelfenster", `src/app/berechnungen/page.tsx`):

- **Wetter** (`src/lib/weather/rating.ts`): the worst over points and both halves. Thunderstorm is poor, fog fair; precipitation per half, gusts and wind chill by limits. Cloud alone doesn't count.
- **Verhältnisse** (`src/lib/conditions/rating.ts`): the thinnest snow depth over the points; ski and snowshoe tours need snow. The avalanche danger will be a second cause here.
- Each has a filter, named "Wetter" and "Verhältnisse" (beliebig, Mittel, Gut: at least this good, as the title's tooltip says), "Gut" by default; on days without a forecast they don't apply. Fresh snow over 48 hours is shown, not rated. Columns show the rating as an icon whose shape tells it apart without colour; a tooltip (the details on phones) gives the reasons, the values per half day, the source and links to MeteoSwiss's local forecast and the explanation page. Without a rating (no forecast for the day or the tour's points, no snow depth) the columns stay and a grey icon's tooltip says why.

The criteria below are the fuller plan.

Each criterion (in `src/lib/criteria.ts`) applies to certain activities, measures the worst value over the daytime window (08–16) at the tour's weather points (as a `Sourced` value), and compares it with the user's limit:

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

The tour details show the hourly values over the day, so every decision can be traced.

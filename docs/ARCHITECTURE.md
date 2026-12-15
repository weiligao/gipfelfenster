# Architecture

How Gipfelfenster works today, including its data sources and their licenses. What comes next is in [ROADMAP.md](ROADMAP.md), the rules for changing code in [AGENTS.md](../AGENTS.md).

## Principles

- **Durable data → Postgres, expiring data → Redis, heavy computation → GitHub Actions, Vercel only serves.** Everything fits the free tiers (Vercel Hobby, Neon, Upstash, GitHub Actions); check the quotas before adding a source or a job.
- **The app narrows the choice, the user decides.** Ratings are hints that show their reasons; the app never says a tour is safe.
- **Every displayed value has a source.**

## Stack

| Part | Choice |
|---|---|
| App | Next.js (App Router), TypeScript strict, Tailwind, Vercel Hobby (non-commercial) |
| Database | Neon Postgres with PostGIS and pg_trgm (Vercel Marketplace), Drizzle ORM |
| Cache | Memory of the function instance and Next's data cache (see "Request flow"); Upstash Redis is connected for rate limits but not used yet, since no public route calls a third party |
| Heavy jobs | GitHub Actions: Camptocamp import (weekly), travel times (nightly, connection scan in TypeScript), weather (twice a day) |
| Quality | Vitest, Playwright with axe, ESLint, Prettier, knip, dependency-cruiser, lefthook, release-please |

## Code layers

Enforced by dependency-cruiser (`.dependency-cruiser.cjs`):

- `src/lib/`: pure logic: travel time per tour, ratings, activity profiles, grades, `Sourced<T>`, deep links, travel-row decoding, i18n.
- `src/server/`: `db/` (Drizzle schema and queries), the clients of each source (`sources/<source>/`, each with a timeout and retries), `search.ts` (orchestration).
- `src/app/`: pages and the API route `api/tours`.
- `pipelines/`: jobs that run only in GitHub Actions.

Within `src/lib/` and `src/server/`, code is named by where data comes from and what it becomes:

- **`sources/<source>/`:** everything that knows one source's format: Camptocamp's client, record trimming, import plan and mapping (`src/lib/sources/camptocamp/`, `src/server/sources/camptocamp/`), the GTFS stops (`src/lib/sources/gtfs/`). A new source (swissTLM3D, OSM) gets its own folder, its own `pipelines/import-<source>/` and its own `.github/workflows/import-<source>.yml`, and writes `source_records` and legs like Camptocamp does.
- **`tours/`:** what doesn't depend on a source: the tour types (`src/lib/tours/tour.ts`), filtering, the cached form and the result list (`src/lib/tours/`), loading tours from the database and the sample tours (`src/server/tours/`). Code here never imports from `sources/`; sources map to its types.
- **`travel/`:** travel times, from the GTFS timetable.

## Request flow

```mermaid
flowchart LR
  U[Browser: filters, list] -->|search in the URL| P[Home page, rendered on Vercel]
  U -->|show more| A[/api/tours/]
  P & A --> M[Memory and data cache]
  M -. new version .-> C[(Postgres: tours, travel_rows, weather_days)]
```

1. Filters in memory over the cached tours (activity, grade, route type, ascent).
2. Travel time from the origin's rows (see "Travel time per tour").
3. Weather and snow at the tour's weather points over the activity's window (08–16 for ski and snowshoe tours), rated good / fair / poor (see "Ratings"). The app doesn't estimate when you are where (see "No durations").
4. Sorted, then the first 20 rendered.

The search lives in the URL (`src/lib/tour-search.ts`), and the server renders the first page of the fitting tours into the home page (`src/app/page.tsx`, `src/server/search.ts`). "Show more" appends the next 20 from `GET /api/tours` (`src/app/api/tours/route.ts`), the same search answered from the same memory and cache. Header, footer, the privacy and legal pages and the light/dark switch follow UtoTouren's structure.

- **Caching, in three layers** (`src/server/search.ts`), so a search usually reads nothing:
  1. **Memory of the function instance** (`src/server/memo.ts`): the decoded tours of each activity for the current import, and the decoded travel rows per nightly version, origin and date. With Fluid compute one instance serves many requests, so a warm instance answers from here. The versions are rechecked every minute.
  2. **Next's data cache**, shared by all instances and kept across deployments: read only when an instance starts cold or a version changes. Vercel bills it per 8 KB read (Hobby: 500,000 reads and 10 GB a month) and skips entries over 2 MB, so the tours are cached in a compact form (`src/lib/tours/pack.ts`, about 120 bytes per tour, about 500 KB for the ski tours) and the travel rows in their binary form, base64-encoded. The versions are rechecked here every 5 minutes.
  3. **The database**: read once per Camptocamp import and activity, and once per nightly version, origin and date (Neon's free plan allows 5 GB of transfer a month).

  Filtering, sorting and paging run in memory (`src/lib/tours/filter.ts`), and each tour's travel time comes from the rows (`src/lib/travel/tour-day.ts`). The CDN can't help the page itself: every filter combination is its own URL, rendered per request. The browser keeps only the user's filters (`localStorage`), never the tours.
- **Filters:** everything that narrows the list is a filter, in one form (`src/app/components/Filters.tsx`), laid out like UtoTouren's: a filter button with the count of active filters collapses the panel. At most four are always visible, the ones most people change per search: date, activity, travel time there and back, grade. Everything else sits behind "advanced filters", in the same rows (route type, ascent, minimum weather and conditions, show tours with missing values). Filters with a strong default ("good" for weather and conditions) count as set only when loosened. A filter's title can carry a short note, with a link to the calculations page, in a toggletip: it opens on click, tap or Enter, not on hover, so mouse, touch, keyboard and screen readers get the same. A new filter goes there unless it is used more than one of the four. Tours with a missing value the search filters on are hidden by default. Sorting isn't a filter: from sm up each column head sorts by its column and a second click reverses the order (`aria-sort` on the head); on phones, where the heads are hidden, a column choice and an order button sit above the list (`src/app/components/TourSort.tsx`). Unknown values come last either way; without travel times for the day, the list is sorted by name. Values different from the default show as chips that remove them; defaults stay out of the URL, and parameters the app no longer has are ignored.
- **Remembered filters:** every filter except the day is kept in the browser's `localStorage` (`src/app/components/useRememberedFilters.ts`) and restored on a visit whose URL sets none. The URL stays the search, so links keep working as sent. Nothing about the user is stored on the server.
- **Table:** like UtoTouren's: route type (icon), title, grade, ascent, descent, highest point, travel time, weather and conditions. No stops and no durations. On phones each row shows only the title. Every row's chevron opens a quick view of the tour's day in place, to compare several (the tour page's sections, compact; on phones with the values the columns show from sm up), with «Tour-Seite öffnen» and a button that copies the page's link; the title opens the tour's page for the day (below). The travel time is plain text; the rating icons have a short hint without links (the rating and its main reason), with the normal pointer, so nothing clickable sits in a hover tooltip and a dotted underline always means a note that opens on click. Without travel times for the chosen day, the list shows without them and says why. "Show more" adds 20 at a time, with no cap.
- **Tour page:** `/tour/<id>?date=YYYY-MM-DD` (`src/app/tour/[id]/page.tsx`, tomorrow without a date), one tour on one day, to share or bookmark; it renders on the server and works without JavaScript. The id is the leg's, which the import keeps across runs (it upserts on source, route and activity), so a link lasts as long as Camptocamp keeps the route. The page has the same sections on every width (`src/app/components/TourDetails.tsx`): the values, travel (the two journeys the travel time adds up), ratings (weather and conditions with their reasons) and waypoints (one table of the weather for the morning and the afternoon and the snow of the day at each waypoint, with the forecast's source and time), then the Camptocamp link; a button next to the title copies the page's link. Each journey shows departure and arrival only (the nightly rows don't keep the changes in between); its title gives its length and whether it is the earliest there (latest back) that counts, or how many slower ones arrive earlier (leave later), so the user sees how much room the day has; a link of its own opens it in SBB's timetable. A date dropdown reloads the page for another day; a tour without a connection that day says so instead of being hidden. Its title and description (travel time, ratings) make a shared link's preview; the canonical URL leaves out the date. An unknown id gets the 404 page.
- **JavaScript:** the controls use it, as in UtoTouren (the filter and advanced-filter toggles, the switch for missing values, the rows' chevrons, copying a tour's link, appending rows, the tour page's date dropdown, the back-to-top button). The first page of results still renders on the server, so the list shows before the scripts load.

## Background jobs

```mermaid
flowchart LR
  G[GitHub Actions] -->|weekly| CI[Camptocamp import: routes, GTFS stops]
  G -->|nightly| TT[Travel times: connection scan on GTFS, next 14 days]
  G -->|twice a day| W[Weather: MeteoSwiss forecast via Open-Meteo, next 5 days]
  G -->|on main| M[Database migrations]
  CI --> PG[(Neon Postgres)]
  TT --> PG
  W --> PG
  M --> PG
```

### Camptocamp import

Weekly and on demand (`.github/workflows/import-camptocamp.yml`, code in `pipelines/import-camptocamp` and `src/server/sources/camptocamp/`):

1. Stops: the stations in the Swiss GTFS `stops.txt` replace `stops`. A stop's ID is its DiDok number, the same number the travel times use.
2. Routes: page through Camptocamp's list of Swiss ski and snowshoe routes, which carries each document's `version`. Fetch the full record only for routes that are new or have a higher version than in `source_records`; mark routes that left the list as withdrawn. No watermark is kept: a failed run is caught up by the next one. Camptocamp's change feed isn't used (worldwide, all document types, includes user names).
3. Editing an access waypoint probably doesn't change the route's version, so the first scheduled run of each month (and a manual run with `full`) fetches every route again. Requests go one at a time, one per second, with a user agent naming the project. Timeouts, 429 and server errors are retried after the wait `Retry-After` asks for (up to ten minutes), otherwise after 30 s and then 2 min; a run stops after 20 failures in a row.
4. Before a record is stored, its outings, images and every author or user field are dropped (personal data; outings may only be linked). `source_records` keeps the route's own facts and its waypoints.
5. All active records are mapped (`src/lib/sources/camptocamp/route.ts`): access points get their nearest stop within 2 km (PostGIS); summits, passes and huts linked to the route are kept as weather points, all those Camptocamp links, without checking that they lie on the route. For huts that is a judgment: in a sample of 80 routes, every hut on a route with a track lay on it (4–21 m), but a hut only near the route would count in the ratings too. Other waypoint types are left out. The run ends with a coverage report in the job summary ("X of N routes usable", by exclusion reason). `meta.tours` records when the tours were last imported; the page's cache is keyed by it.
6. Forecast pages: each access point, summit, pass and hut that is one of MeteoSwiss's points of interest (the nearest within 300 m and 150 m of elevation, from MeteoSwiss's open data list of local forecast points, `src/lib/sources/meteoswiss/points.ts`) gets that point's own local forecast page. Other access points get the page of the nearest locality in swisstopo's directory (`src/lib/sources/swisstopo-localities/`); other summits, passes and huts get none, since a village's forecast is for the valley. MeteoSwiss names a few places its own way (`src/lib/sources/meteoswiss/forecast-page.ts`), so each page is checked with one HEAD request (one per second) before the waypoint table links it; a page is checked again when its place changes or after 180 days (`src/server/sources/meteoswiss/forecast-pages.ts`).

### Travel times (pipeline)

Nightly and on demand (`.github/workflows/travel-times.yml`, code in `pipelines/travel-times`, `src/server/travel/` and `src/lib/travel/`): download the current GTFS feed, stream it into flat arrays (only the trips running in the next 14 days and the night before), then for each date and origin compute the profiles to and from every trailhead stop (see "Travel times" below) and store them in `travel_rows` under a new version. The switch to the new version and the removal of the old one happen in one transaction, so the site never reads a half-written night. On a GitHub runner it takes about 6 minutes and under 1 GB of memory per origin. It opens a connection only to read the trailheads and to save, and holds none while it computes: Neon suspends an idle compute after 5 minutes and drops its connections.

### Weather (pipeline)

Twice a day, after new MeteoSwiss model runs, and on demand (`.github/workflows/weather.yml`, code in `pipelines/weather`, `src/server/weather/`, `src/lib/weather/` and `src/server/sources/open-meteo/`):

1. Points: every access point, summit and pass of a leg (`leg_access_points`, `leg_points`), snapped to 0.01° and 50 m of elevation, so tours sharing a car park or a summit share a point (`src/lib/weather/points.ts`). A run stops before calling Open-Meteo when there are more than 4,500 points, under half of the free daily limit, since it runs twice a day.
2. Fetch: Open-Meteo's forecast with MeteoSwiss's models (`meteoswiss_icon_seamless`: ICON-CH1, then ICON-CH2, up to about 5 days), hourly, at each point's elevation; the 2 days before for fresh snow. 50 points per request, 6 s apart (Open-Meteo allows 600 points a minute). GitHub's runners share IP addresses and Open-Meteo counts per address, so each answer's `X-RateLimit-Remaining` decides: with less than a request left, the next one waits for the window's reset, at most 10 minutes. A refusal is logged with Open-Meteo's reason and tried again up to 5 times (`Retry-After`, otherwise 1, 2, 5 and 10 minutes); a used-up daily limit stops the run. From the runners, Open-Meteo's server now and then accepts no new connections for a few seconds (on every runner at once), so a request without answer is tried again after 10 seconds, up to 10 times. The pipeline keeps its connection to Open-Meteo open between requests (60 s instead of Node's 4 s), so most requests need no new connection. The job may take up to 60 minutes.
3. Per point and day (`src/lib/weather/day.ts`), over each activity's window (`src/lib/activities.ts`; ski and snowshoe 08–16, halves 08–12 and 12–16, Swiss time): for each half the most severe weather code, the precipitation, the strongest gust and the lowest wind chill; the snow depth at the window's start and the snowfall in the 48 hours before it. A day with a missing hour in the window has no value.
4. Store: one row per date and window in `weather_days`, with the values of every point, under a new version, switched in `meta.weather` in one transaction like the travel times.

The page combines a tour's points when it reads them (`src/lib/weather/tour.ts`), so the pipeline doesn't depend on how tours are filtered or rated.

## Data storage

### Data model

- `nodes`: access point, hut, summit, pass, car park; access points with the nearest stop within 2 km and its distance; access points, summits, passes and huts with their MeteoSwiss forecast page, whether it exists, and the locality it is for (none when the page is the waypoint's own).
- `legs`: route segment for one activity: kind (day tour now; approach, summit route, crossing, descent later), route type (round trip or traverse), grade as shown plus the original and a rank, elevation up and down, horizontal distances and how they were obtained, highest point, aspects, source. No route lines are stored.
- `leg_access_points`: where a leg can start and end (see "Start and end").
- `itineraries`: what the UI calls a tour: number of days, start and end stop, aggregates. A day tour is an itinerary with one leg.
- `itinerary_legs`: day, order, overnight hut.
- `leg_points`: the summits, passes and huts of a leg; with its access points, they are where the weather and snow are checked.
- `stops` (from GTFS), `source_records` (raw records as fetched: source, kind, ID, version, payload, fetched, withdrawn), `meta`.
- `travel_rows`: origin, date, direction (`out`, `back`), version → `bytea` with the journeys per trailhead stop (see "Travel times"). `meta.travel` names the version in use and the dates it covers.
- `weather_days`: version, date, window → JSON with the 10 values of each weather point (node). `meta.weather` names the version in use, when it was computed and the dates it covers.

Values are stored as plain columns; queries put them together as `Sourced` values, with the source and license from `source` and the as-of time from the record's fetch time.

### Migrations

- The schema lives in `src/server/db/schema.ts`. `npm run db:generate` writes versioned SQL to `drizzle/`; review it and commit it with the schema change. (The script sets the `react-server` condition, because the schema imports `server-only`.)
- The first migration enables PostGIS and pg_trgm. drizzle-kit 0.31 drops the SRID of PostGIS columns, so migrations that add one set `geometry(Point, 4326)` by hand; CI checks it.
- CI (`migrations` job) checks that the committed migrations match the schema and applies them all from scratch to a `postgis/postgis` service container.
- Production is migrated by `release.yml` on every push to `main` after the checks pass (`npm run db:migrate` with the `DATABASE_URL` secret, the unpooled Neon address), and a release deploys only after that. Never from the Vercel build, never with `drizzle-kit push`.
- Each PR gets its own Neon branch, `preview/pr-<number>`, created by CI (`ci.yml`, `preview-database`): a copy of production at the time the branch was created, with the PR's migrations applied. The preview deployment connects to it instead of production, so a PR that changes the schema never touches production data. `.github/workflows/preview-cleanup.yml` deletes the branch when the PR is closed. Later imports to production don't reach an existing branch.
- Breaking changes in two steps: expand, deploy, contract.
- The Python pipelines write data only; they never change the schema.

## External sources

What each source provides and its license: see "Data sources" below. When they are contacted:

| Source | Contacted by | When |
|---|---|---|
| Camptocamp routes, GTFS stops | Camptocamp import (GitHub Actions) | Weekly and on demand |
| GTFS timetable | Travel-time pipeline (GitHub Actions) | Nightly |
| Open-Meteo (MeteoSwiss forecast) | Weather pipeline (GitHub Actions) | Twice a day |
| MeteoSwiss local forecast points (open data CSV) | Camptocamp import (GitHub Actions) | Weekly |
| MeteoSwiss local forecast pages | Camptocamp import (GitHub Actions) | One HEAD request per new place, again after 180 days |

Tests and builds never contact a source: `fetch` is mocked and fixtures are saved and anonymized.

## API endpoints

| Endpoint | Access | What it does |
|---|---|---|
| `GET /api/tours` | Public | One page of the home page's results, for "show more"; answered from memory and the data cache, no third-party API |

## Environment variables

Values live in Vercel and GitHub, never in the repo. Local development needs none (`npm run dev:sample`, see CONTRIBUTING.md).

| Variable | Where | Description |
|---|---|---|
| `DATABASE_URL` | Vercel: set by the Neon integration. GitHub: secret, set by hand | Postgres connection. In Vercel the pooled address, for the app; in GitHub the unpooled (direct) address, for migrations and pipelines |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Vercel: set by the Upstash integration | Redis, for rate limits; not read by the app yet |
| `VERCEL_TOKEN` (secret), `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (variables) | GitHub | Deployments from GitHub Actions |
| `NEON_API_KEY` (secret), `NEON_PROJECT_ID` (variable) | GitHub | Creating and deleting each PR's Neon branch |
| `RELEASE_APP_PRIVATE_KEY` (secret), `RELEASE_APP_ID` (variable) | GitHub | The release GitHub App, whose token release-please uses so the release PR's checks run without approval |

The Neon integration also adds `DATABASE_URL_UNPOOLED` and `PG*` and `POSTGRES_*` variables, and the Upstash integration `KV_URL`, `REDIS_URL` and a read-only token; the app doesn't use them.

## Source links

Every displayed value is a `Sourced<T>`: value, source name and URL, as-of time, license, and method (stated, parsed, calculated). Each tour's page links its Camptocamp route, each journey there links SBB's timetable, and its waypoints link MeteoSwiss's local forecasts; the credits the licenses require are listed on the legal page (`src/app/legal/page.tsx`). Links are plain links: nothing is sent to a third party until the user clicks.

| Value | Link |
|---|---|
| Route, grade | Camptocamp route |
| Travel time | Timetable from opentransportdata.swiss (calculated); each journey links SBB's timetable, opened at that connection (`src/lib/travel/sbb-link.ts`, the format sbb.ch itself shares: the one in SBB's guide "Deep Linking SBB Fahrplan" ignores date and time) |
| Weather, snow | Under the waypoint table on a tour's page: «Quelle: MeteoSwiss über Open-Meteo» and when the forecast was made. Each waypoint MeteoSwiss knows links its own local forecast by its name; a start without one links its village's («Lokalprognose Andermatt») |

## Travel times

Computed every night in GitHub Actions for the next 14 dates, from each origin to every stop where a tour starts or ends, and back. The code is pure logic in `src/lib/travel/`; the pipeline only loads the timetable and stores the results.

- **Method:** the Connection Scan Algorithm (Dibbelt, Pajor, Strasser, Wagner) over the Swiss GTFS feed (`scan.ts`). It gives exact departure and arrival times, so the page can show the journeys there and back. r5py, planned at first, gives durations per time slot instead.
- **Changes and walks:** staying on the same trip needs no change time. Changing vehicles at a stop takes the feed's minimum change time (`transfers.txt`), otherwise 2 minutes. Stops close together, such as a station and its bus stop, are joined by short walks.
- **Profiles:** for each moment someone can leave the origin, the earliest arrival at every stop; for each moment someone can arrive home, the latest departure from every stop (`profile.ts`). Per stop and direction, only Pareto-optimal connections are kept: none leaves later and arrives no later. A 04:30 that waits an hour to arrive with the 05:40 is dropped.
- **Choosing a connection:** see "Travel time per tour": the shortest journey there arriving by 12:00, the shortest back leaving between 14:00 and 30 minutes after sunset.
- **Origin:** Zürich HB (`src/lib/travel/origins.ts`), a neutral starting point for the public site. Every function takes the origin as a parameter; user-chosen home stations come later as more origins (ROADMAP.md, "Your own home station").
- **Storage:** one `bytea` per origin, date and direction in `travel_rows`, with the journeys per stop as departure and arrival minutes (`rows.ts`). Each night's rows get a new version, switched in one transaction; the previous night's rows stay until the next run, because the page caches the live version number for 5 minutes.

### Scaling to many origins

One scan covers one origin and every trailhead at once, for every departure time. So the cost grows with the number of origins, not with destinations or combinations: about 6 minutes of GitHub Actions and 7 MB of storage per origin for 14 days (twice that while the previous night is kept). Every Swiss stop as an origin (about 25,000) is out of reach; user-chosen home stations go through hubs (ROADMAP.md, "Your own home station"):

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

## Decisions for what comes next

Recorded now, so that the work in the roadmap doesn't need a refactor:

- **Conditions are computed ahead, like travel times and the weather:** a GitHub Action computes weather, avalanche and snow values for every tour a few times a day and stores them per tour and day. The page reads them like the travel rows, from memory and the data cache, and never calls Open-Meteo, SLF or MeteoSwiss per search. The few live calls left (the OJP check, later) stay cache-first and rate-limited.
- **Own IDs, legs from several sources** (schema with the second route source): tours and legs keep stable IDs of their own, independent of any source, for links, the map and the MCP endpoint. A `leg_links` table records which source records a leg came from; for each field, an order of precedence says which source wins, and where sources disagree both values are shown.
- **Activity profiles** (`src/lib/activities.ts`, with the travel bounds and the weather and snow limits; hiking adds its own): one profile per activity holds what differs between activities: travel bounds, grade scale, default filters, weather limits and whether avalanche danger applies. Code asks the profile instead of checking for "skitouring" or "snowshoeing".
- **License and attribution of published data** (with `/api/search` and the MCP endpoint): every response states its sources and their licenses (Camptocamp CC BY-SA, OSM ODbL, swisstopo) and links each tour to its source. A database derived from OSM or Camptocamp that is published is shared alike. Camptocamp outings are never published, only linked.

## No durations

The app doesn't estimate how long a tour takes. A calculated duration would be trusted as if it were measured, and turning it into a plan (leave, summit, back) would make the app a planner. It narrows the choice; the user judges whether they make the last journey home. Camptocamp's `calculated_duration` (see "Data sources") isn't shown either, for the same reason. The import no longer writes `legs.duration_min`; the column is dropped in a later migration.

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

## Ratings

Two ratings per tour and day, each good / fair / poor, from the forecast at the tour's access points, summits, passes and huts over the activity's window (thresholds in `src/lib/activities.ts`, explained on the calculations page, `src/app/berechnungen/page.tsx`):

- **Weather** (`src/lib/weather/rating.ts`): the worst over points and both halves. Thunderstorm is poor, fog fair; precipitation per half, gusts and wind chill by limits. Cloud alone doesn't count.
- **Conditions** (`src/lib/conditions/rating.ts`): the thinnest snow depth over the points; ski and snowshoe tours need snow. The avalanche danger will be a second cause here.
- Each has a filter, named weather and conditions (any, fair, good: at least this good, as the title's note says), "good" by default; on days without a forecast they don't apply. Fresh snow over 48 hours is shown, not rated. Columns show the rating as an icon whose shape tells it apart without color; its hint gives the main reason, and the tour's page gives all reasons and one table per tour: the weather at each waypoint for the morning and the afternoon, and the snow depth and fresh snow at each waypoint for the day (the avalanche danger will be one more column), with one line naming the source and when the forecast was made; waypoints MeteoSwiss knows link their own local forecast. Without a rating (no forecast for the day or the tour's points, no snow depth) the columns stay and a gray icon's hint says why.

## Data sources

Checked in December 2026. Check terms, limits and endpoints again before relying on a source for something new.

| Data | Source | Access | License / credit |
|---|---|---|---|
| Routes, grades, access points, summits, passes, huts | [Camptocamp](https://www.camptocamp.org) API v6 | Free, no key | Routes and waypoints CC BY-SA 3.0 |
| Stops, travel times | [opentransportdata.swiss](https://opentransportdata.swiss) GTFS | Free, no key (dataset permalink) | Credit opentransportdata.swiss |
| Weather and snow depth | [Open-Meteo](https://open-meteo.com) with MeteoSwiss ICON-CH1/CH2 | Free for non-commercial use, 10,000 points a day | CC BY 4.0, credit MeteoSwiss and Open-Meteo |
| Localities | swisstopo, Amtliches Ortschaftenverzeichnis mit PLZ (WGS84 CSV) | Free open government data | Credit swisstopo |
| Local forecast points | MeteoSwiss open data, `ogd-local-forecasting_meta_point.csv` | Free open government data | CC BY 4.0, credit MeteoSwiss |
| Local forecast pages | MeteoSwiss (linked, not read) | Linking | Credit MeteoSwiss |

All are credited on the legal page. Sources planned for later are listed in [ROADMAP.md](ROADMAP.md).

### Camptocamp

API: `https://api.camptocamp.org`. Area 14067 is Switzerland.

- Routes in Switzerland (December 2026; one route can have several activities): ski tours 5,048, hiking 2,462, mountain climbing 856, high tours (`snow_ice_mixed`) 792, snowshoe 541, via ferrata 63.
- No duration in hours. `durations` is the list of possible lengths in days (`"1"` … `"10"`, `"10+"`); a route without `"1"` (and a non-empty list) is a multi-day tour.
- `calculated_duration` is **in days**, computed by Camptocamp when a route is saved, and only on routes saved since the feature was added (14 of 75 sampled). Gipfelfenster doesn't use it (see "No durations").
- Geometries are GeoJSON strings in Web Mercator (EPSG:3857), converted to WGS84 on import.
- `route_types`: `return_same_way`, `loop`, `loop_hut`, `traverse`, `raid`, `expedition` (several possible).
- In a sample of 75 Swiss ski and snowshoe routes: 64 have an access waypoint, 72 have `height_diff_up`. Ski tours: 88 % have `labande_global_rating`; snowshoe tours: 94 % have `snowshoe_rating` (see "Grades").
- `public_transportation_rating` is "unknown service" on every route sampled, so the stop is derived from the access point.
- Outings (`/outings?r=<route_id>`) are CC BY-NC-ND and contain author names: the import drops them.

### Public transport (opentransportdata.swiss)

The official open data platform for Swiss public transport, run by SBB (SKI+ team) for the Federal Office of Transport. It covers all operators, including PostBus and the cable cars in the official timetable.

- The GTFS feed is published per timetable year (`timetable-<year>-gtfs2020`) and updated during the year; next year's appears in autumn. The December 2026 feed: `stop_times.txt` 1.6 GB, `trips.txt` 170 MB, `transfers.txt` (minimum change times between stops) 150 MB, `frequencies.txt` for a few lifts and shuttles.
- SBB's own APIs are business offers with a contract and are not needed; transport.opendata.ch is an unofficial community API, not a basis.

### Weather (Open-Meteo, MeteoSwiss models)

`models=meteoswiss_icon_seamless`: ICON-CH1 (about 1 km grid) for about the next 1.5 days, then ICON-CH2 (about 2 km) up to about day 5, hourly. No global model yet, so there is no forecast after about day 5. The free tier allows 600 points a minute, 5,000 an hour and 10,000 a day, for non-commercial use; the pipeline stays under half of that per run (see "Weather (pipeline)"). Temperature is corrected to each point's elevation.

The waypoint table links MeteoSwiss's local forecasts: a summit, pass, hut or start that MeteoSwiss knows by name at `meteoschweiz.admin.ch/lokalprognose/<name>.html`, other starts at their locality's `…/lokalprognose/<locality>/<postcode>.html` (`meteoswiss.admin.ch/local-forecasts/…` in English). The points come from MeteoSwiss's list of local forecast points, the localities from swisstopo's directory, both downloaded by the Camptocamp import; the import checks that each page exists, since MeteoSwiss spells a few places its own way. On phones the link may open the MeteoSwiss app; that is MeteoSwiss's doing and not documented.

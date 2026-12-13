# Roadmap

Gipfelfenster is built in small increments. Each takes about 1–2 weeks of evenings, goes live in production, gives one result you can use, and has an acceptance test (automated where possible, plus a short manual check described in the PR).

## Decisions

| Topic | Decision |
|---|---|
| Users | Public, with travel from Zürich HB first; user-chosen home stations later |
| Season | Winter first: ski and snowshoe tours. Summer (hiking, high tours, via ferrata) from April. Climbing (alpine and rock) after hiking |
| Travel time | Computed every night for the actual next 14 days from each origin (Zürich HB for now). User-chosen home stations add more origins (see "Your own home station" below) |
| Start and end | Only Camptocamp routes with an access point and a stop within 2 km; a traverse also needs a second access point (its end). Travel time counts there and back |
| Duration | Munter's formula, labelled "calculated"; buffer set by the user (default 20 %) |
| Go/no-go | The app measures, the user sets the limits (avalanche danger, weather, snow). The app never says "safe" |
| Avalanches | Only for ski and snowshoe tours: maximum danger level at the route's elevation and aspect, default 2 |
| Conditions | Camptocamp outings are shown and linked only (CC BY-NC-ND) |
| Access | Production is public, cache-first and rate-limited |
| Language | German UI, i18n ready for English |
| Multi-day tours, huts | After Phase 0 |

## Phase 0: winter, ski and snowshoe tours

### Increment 1: Ski and snowshoe tours that fit my day

- **Value:** a list of Swiss ski and snowshoe tours, filterable by grade, elevation gain and maximum duration (tours with unknown duration can be included), each with a calculated duration and a Camptocamp link.
- **Contents:** Neon + Upstash through the Vercel Marketplace; Drizzle schema and first migration (PostGIS, pg_trgm); `pipelines/catalogue-import` (GitHub Action, weekly and manual): Camptocamp ski and snowshoe routes in CH → raw records → nodes, legs, itineraries; GTFS `stops.txt` → stops; access point → nearest stop within 2 km, otherwise the route is excluded; round trip or traverse (start and end access points, see ARCHITECTURE.md); duration with Munter's formula (ski 4 up / 10 down, snowshoe 3 up / 5 down units per hour; horizontal distance from Camptocamp or the straight line to the top; unknown without an ascent); grade mapping per activity (SAC ski scale, WT1–WT5); page with form and list.
- **Acceptance:** unit tests for duration, grades and import mapping (fixtures, `fetch` mocked); coverage reported ("X of N routes usable"); 5 tours checked by hand against Camptocamp; the meaning of Camptocamp's `calculated_duration` documented.

### Increment 2: Can I get there and back by train?

- **Value:** for a date: arrival at the start stop, timeline (start → summit → back at the stop), last train home, "home by". Only tours that fit the day. SBB links with date and time.
- **Contents:** `pipelines/travel-times` (GitHub Action, nightly): a connection scan on the current GTFS feed, from each origin to all trailhead stops and back, for the next 14 dates; per stop the Pareto-optimal connections (see ARCHITECTURE.md, "Travel times") → `travel_rows` with a version switch. Timeline in `src/lib`. Form: date, earliest departure (06:00), home by (21:00). Live check of the top 10 with OJP. SBB deep links per the official "Deep Linking SBB Fahrplan" guide.
- **Acceptance:** timeline unit tests; 10 random (stop, date) pairs against the SBB app within ±5 min; the pipeline runs nightly without failures for a week; test on a phone whether SBB links open the SBB Mobile app.

### Increment 3: Ranked by weather at elevation

- **Value:** tours checked against the weather at the start, along the way and at the summit, at the time you're there, with the user's limits; chips with elevation, time and source.
- **Contents:** weather points per leg (access point, every 500 m, summit); Open-Meteo (MeteoSwiss ICON-CH1/CH2) for temperature at elevation, wind and gusts (pressure level near the summit), fresh snow, freezing level, cloud, precipitation, model snow depth; grid snapping and Redis cache; criteria with limits (see ARCHITECTURE.md), including minimum snow depth and "skis on from".
- **Acceptance:** criteria unit tests with weather fixtures; 3 tours compared with the MeteoSwiss local forecast; the summit chip shows the timeline time.

### Increment 4: Avalanche danger on my route

- **Value:** for ski and snowshoe tours, the form asks for the maximum danger level (default 2); each tour shows the level at its elevation and aspect and the avalanche problems, with the bulletin link. Tours above the limit are hidden, with a count.
- **Contents:** SLF CAAML client (cached until the next issue); warning regions (PostGIS); core zone (elevation limit, aspects) vs the route; disclaimer.
- **Acceptance:** fixtures for several bulletin cases; 5 routes compared with the White Risk map; not shown for other activities (Playwright).

### Increment 5: Current conditions

- **Value:** per tour, the latest Camptocamp outings (date, condition rating, link) and measured snow depth and new snow from the nearest station at a similar elevation.
- **Contents:** daily Vercel cron for new outings (show and link only); SLF measurement API (register for live data first) and MeteoSwiss stations; measured snow depth as a check for the snow depth criterion.
- **Acceptance:** anonymised fixtures (no author names); links work; "no report in the last 14 days" shown correctly.

### Increment 6: On the map

- **Value:** results on a swisstopo map, coloured by result, with a slope > 30° overlay; list and map stay in sync.
- **Contents:** MapLibre with swisstopo tiles, GeoJSON from the search API, clustering, route lines where Camptocamp has them.
- **Acceptance:** Playwright on desktop and phone with axe; list and map show the same tours; no horizontal scrolling.

## After Phase 0 (order to be decided)

- **Summer:** hiking, high tours and via ferratas with their own weather limits (thunderstorms, snow line, freezing level); OSM hiking routes and via ferratas as additional sources.
- **Climbing:** alpine and rock climbing with their grades and weather (dry rock, thunderstorms, temperature on the face).
- **Hut tours:** two-day tours (approach + summit route), later hut to hut and longer; hut availability only with SAC.
- **More sources, merged:** swisstopo/SAC ski routes, OSM; matched at leg level.
- **Your own home station:** each user enters their station, and travel times are computed from it. Measured on the first runs: about 6 minutes of GitHub Actions time and about 7 MB of storage per origin for 14 days. So Neon's free 1 GB holds roughly 100–150 origins, and one GitHub job (6 hours at most) about 60. In order:
  1. **Each station once:** users share stations, so the number of origins grows much more slowly than the number of users.
  2. **Parallel jobs:** a GitHub Actions matrix (free for public repos), each job computing a share of the origins and writing its rows under the same new version; a final job switches to it. Each job saves its rows as it finishes, so a night no longer has to fit in one job's memory, and the next run deletes rows of a version that never went live.
  3. **Hub stations**, past roughly 100–150 origins: precompute from about 50 hubs (Zürich HB, Bern, Luzern, Chur, …) and add the user's trip to the nearest hub, checked live with OJP. Storage and nightly compute then stay fixed, however many users there are.
  - **Ruled out:** computing a station on demand when it's first asked for. A scan takes about 25 seconds per day, too slow for a page and far beyond Vercel Hobby's 4 CPU-hours a month.
  - **Also needed:** the station stays in the URL and the browser, never on the server (privacy check); stricter rate limits; licence check.
- **Later:** car travel, MCP endpoint, accounts and a weekly e-mail, a reduction method for avalanche risk, SAC Tourenportal data (partnership).

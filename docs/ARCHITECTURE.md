# Architecture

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
| Heavy jobs | GitHub Actions: catalogue import (weekly), travel times (nightly, Python with r5py) |
| Schedules on Vercel | Vercel Cron (daily on Hobby): new Camptocamp outings |
| Map | MapLibre GL JS with swisstopo tiles |
| Quality | Vitest, Playwright with axe, ESLint, Prettier, knip, dependency-cruiser, lefthook, release-please |

## Code layers

Enforced by dependency-cruiser (`.dependency-cruiser.cjs`):

- `src/lib/`: pure logic: duration, timeline, criteria, grades, `Sourced<T>`, deep links, travel-row decoding, i18n.
- `src/server/`: `db/` (Drizzle schema and queries), `clients/` (Open-Meteo, SLF, OJP, Camptocamp; each with a timeout and a Redis cache), `search.ts` (orchestration), `env.ts`.
- `src/app/`: pages and API routes (`api/search`, `api/connection`, `api/cron/conditions`).
- `pipelines/`: jobs that run only in GitHub Actions.

## Request flow

```mermaid
flowchart LR
  U[Browser: form, list, map] -->|date, activity, limits| S[/api/search on Vercel/]
  S --> C[(Postgres: itineraries, legs, weather points)]
  S --> T[(Postgres: travel_rows for home station and date)]
  S --> R[(Redis cache)]
  R -. miss .-> W[Open-Meteo] & A[SLF bulletin]
  S -->|tours, timeline, criteria, sources, GeoJSON| U
  U -->|top 10, on demand| O[/api/connection → OJP/]
```

1. Filters in SQL (activity, grade, season).
2. Travel time from the home station's rows: arrival at the start stop, last usable return.
3. Timeline per tour: the time at each weather point.
4. Weather and bulletin from the cache or the API, then each criterion is checked against the user's limits.
5. Response: green and amber tours (ranked), plus the count of hidden ones and why.

## Offline flow

```mermaid
flowchart LR
  G[GitHub Actions] -->|weekly| CI[Catalogue import: Camptocamp, GTFS stops]
  G -->|nightly| TT[Travel times: r5py on GTFS + OSM, next 14 days]
  G -->|on main| M[Database migrations]
  V[Vercel Cron, daily] --> CO[New Camptocamp outings]
  CI --> PG[(Neon Postgres)]
  TT --> PG
  M --> PG
  CO --> PG
```

## Data model

- `nodes`: stop, hut, summit, access point, car park.
- `legs`: route segment between two nodes: kind (approach, summit route, crossing, descent, day tour), activity, grade scale and value (original kept), elevation up and down, duration (`Sourced`), highest point, aspects, geometry, source.
- `itineraries`: what the UI calls a tour: number of days, start and end stop, aggregates. A day tour is an itinerary with one leg.
- `itinerary_legs`: day, order, overnight hut.
- `leg_weather_points`: points along a leg (access point, every 500 m of elevation, summit) with elevation, grid cell and offset from the start of the leg.
- `stops`, `travel_rows` (origin, date or day type, direction, version → bytea), `sources`, `source_records` (raw records per source), `leg_links` (from merging sources), `meta`.

When more route sources arrive, they are matched at leg level: summits and huts first, then routes by start distance, line overlap, elevation, name and grade. IDs stay stable, manual decisions persist, and when sources disagree both values are shown.

## Migrations

- The schema lives in `src/server/db/schema.ts`. `drizzle-kit generate` writes versioned SQL to `drizzle/`; review it and commit it with the schema change.
- The first migration enables PostGIS and pg_trgm.
- Migrations run only in a GitHub Actions workflow on `main` (`drizzle-kit migrate`), never from the Vercel build, never with `drizzle-kit push` against production.
- Previews use a Neon branch per preview deployment (Neon–Vercel integration), so migrations are tried there first.
- Breaking changes in two steps: expand, deploy, contract.
- CI applies all migrations from scratch to a `postgis/postgis` service container and runs the SQL integration tests against it.
- The Python pipelines write data only; they never change the schema.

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

## Timeline

- A leg that starts at a stop starts at the arrival time from the home station's outbound row (first departure at or after the earliest departure), plus 10 minutes.
- A leg that starts at a hut (later increments) starts at the time stated in the source, or at a default per activity and season worked out backwards from a target summit time (high tours: summit around 08:00–10:00, start between 01:00 and 06:00; spring ski tours: summit around 10:00–11:00). The user can override it.
- Each weather point gets the start time plus its share of the ascent or descent, plus 10 % for breaks.
- The end of the tour gives the first train home; the tour fits if you're home by the chosen time.
- Display: "Arrival 08:12 → summit approx. 11:40 → back at the stop 13:30 → home 15:05".

## Duration

Camptocamp gives no duration in hours, so durations are calculated (`src/lib/duration.ts`) and labelled as such, with Werner Munter's time formula as taught by the SAC (*Bergsport Winter*):

- 1 km of horizontal distance and 100 m of ascent or descent are one unit each. Ascent and descent are each their units divided by a rate in units per hour, then added.
- Default rates, the slower end of the usual ranges: ski tours 4 up, 8 down (usual 8–10); snowshoe tours 3 up, 4 down (usual 4–5). The rates are meant to be adjusted to one's pace, so they can become user settings like the buffer; the import stores ascent, descent and horizontal distances so durations can be recalculated with other rates.
- Horizontal distance: Camptocamp's `route_length`, split evenly between ascent and descent; otherwise the straight line from the access point to the route's highest waypoint (summit or hut) and on to the end, a lower bound. Without either, only the elevation counts.
- The result is moving time without breaks. For the "fits the day" check, the user's buffer is added (set in "My limits", default 20 %) to cover breaks, transitions and conditions.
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
- **Traverse:** it ends at another access point. Camptocamp doesn't say which one is the start, so travel times are worked out for both directions and the shorter total counts.
- A traverse with a single access point (the other end is a hut or unknown), a route without an access point (it usually starts at a hut) and a multi-day route aren't day tours: the import leaves them out and counts them by reason. Their raw records stay in `source_records` for hut tours later.
- The travel-time filter uses the whole journey: home to the start stop plus the end stop back home.

## Go/no-go criteria

Each criterion (in `src/lib/criteria.ts`) applies to certain activities, measures the worst value over the hours and points of the tour's timeline (as a `Sourced` value), and compares it with the user's limit:

- **Red:** limit exceeded. The tour is hidden; the page shows how many were hidden and why ("8 hidden: wind (5), precipitation (3)"), with a "show anyway" switch.
- **Amber:** within 20 % of the limit, or the forecast is uncertain (more than 5 days ahead: never red). Shown with a warning.
- **Green:** ranked by the margin to the limits.

Limits are set in a "My limits" panel and kept in the URL and `localStorage`.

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

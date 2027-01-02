# Architecture

How Gipfelfenster works today, including its data sources and their licenses. What comes next is in [ROADMAP.md](ROADMAP.md), the rules for changing code in [AGENTS.md](../AGENTS.md), setup and scripts in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Principles

- **Durable and precomputed data → Postgres, short-lived answers of live calls and rate-limit counters → Redis, heavy computation → GitHub Actions, Vercel only serves.** Data computed ahead stays in Postgres even when it expires daily: it's written in bulk under a version that goes live in one transaction, and the page reads it through memory and the data cache. Everything fits the free tiers (Vercel Hobby, Neon, Upstash, GitHub Actions); check the quotas before adding a source or a job.
- **The app narrows the choice, the user decides.** Ratings are hints that show their reasons; the app never says a tour is safe.
- **Every displayed value has a source** (see "Sources").
- **Simple:** the simplest solution that does the job and is easy to maintain. More complexity needs a benefit that is worth its cost.

## Stack

| Part | Choice |
|---|---|
| App | Next.js (App Router), TypeScript strict, Tailwind, Vercel Hobby (non-commercial) |
| Database | Neon Postgres with PostGIS and pg_trgm (Vercel Marketplace), Drizzle ORM |
| Cache | Memory of the function instance and Next's data cache (see "Request flow"); Upstash Redis holds only the accounts (see "Accounts") and their rate-limit counters |
| Heavy jobs | GitHub Actions: Camptocamp import (weekly), Mountainbikeland, Wanderland, Veloland, snowshoe trails, winter hiking trails, cross-country trails, swisstopo and via ferratas imports (monthly), travel times (nightly, connection scan in TypeScript), weather (from MeteoSwiss's model files, a Python step, four times a day), avalanche bulletin, measured snow and recent reports (twice a day), trail closures and firing notices (daily), wildlife zones (weekly) |
| Quality | Vitest, Playwright with axe, ESLint, Prettier, knip, dependency-cruiser, lefthook, release-please |

## Code layers

Enforced by dependency-cruiser (`.dependency-cruiser.cjs`):

- **`src/lib/`:** pure logic, such as travel time per tour, ratings, activity profiles, grades, `Sourced<T>`, deep links, travel-row decoding, i18n.
- **`src/server/`:** `db/` (Drizzle schema and queries), the clients of each source (`sources/<source>/`, each with a timeout and retries), `search.ts` (orchestration), `mcp/` (the tools for AI assistants).
- **`src/app/`:** pages and the API routes `api/tours` (with `api/tours/map`, `api/tours/lines`, `api/tours/<id>`, `api/tours/<id>/geometry`, `api/tours/<id>/gpx`), `api/weather-maps`, `api/stops`, `api/mcp` and `api/health`.
- **`pipelines/`:** jobs that run only in GitHub Actions. They write data; they never change the schema.

Within `src/lib/` and `src/server/`, code is named by where data comes from and what it becomes:

- **`sources/<source>/`:** everything that knows one source's format: Camptocamp's client, record trimming, import plan and mapping (`src/lib/sources/camptocamp/`, `src/server/sources/camptocamp/`), the file reader and mapping of ASTRA's signposted routes (Mountainbikeland, Wanderland and Veloland, three sources in one format: `src/lib/sources/astra-routes/`, `src/server/sources/astra-routes/`), those of its signposted snowshoe and winter hiking trails (two sources again: `src/lib/sources/astra-winter-trails/`, `src/server/sources/astra-winter-trails/`), those of SchweizMobil's cross-country trails (`src/lib/sources/schweizmobil-loipen/`, `src/server/sources/schweizmobil-loipen/`), those of the ski and snowshoe routes of swisstopo and the SAC (`src/lib/sources/swisstopo-routes/`, `src/server/sources/swisstopo-routes/`), those of swisstopo's via ferratas (`src/lib/sources/via-ferratas/`, `src/server/sources/via-ferratas/`), the GTFS stops (`src/lib/sources/gtfs/`). A new source gets its own folder, its own `pipelines/import-<source>/` and its own `.github/workflows/import-<source>.yml`, stores its records in `source_records`, maps them to `ImportedLeg` (`src/lib/tours/imported.ts`) and writes them with `src/server/tours/store.ts`, like Camptocamp does, or, when it comes as a whole file, with `src/server/tours/replace.ts`.
- **`tours/`:** what doesn't depend on a source: the activities (`src/lib/tours/tour.ts`), a tour as loaded from the database (`src/lib/tours/loaded.ts`), the legs an import hands over and the stop rule (`src/lib/tours/imported.ts`), writing them (`src/server/tours/store.ts`), filtering, the cached form and the result list (`src/lib/tours/`), loading tours from the database and the sample tours (`src/server/tours/`). Code here never imports from `sources/`; sources map to its types.
- **`notices/`:** what is reported along a tour, such as closed trails: which tours a line or an area concerns (`src/lib/notices/crossing.ts`) and on which days (`closures.ts`, `firing.ts`, `wildlife.ts`). It doesn't depend on a source either.
- **`travel/`:** travel times, from the GTFS timetable.
- **`walks/`:** the walks between a tour's start or end and the stops around it, along swisstopo's paths.

## Design

The rules are in [AGENTS.md](../AGENTS.md), "Design". The shared parts, in `src/app/components/` unless another folder is named:

- **Colors:** `src/app/globals.css`, each for light and dark. ESLint refuses Tailwind's own colors.
- **Buttons and boxes:** `styles.ts`: `primaryButton`, `secondaryButton`, `dangerButton` for what takes something away, `finalDangerButton` for the last click before it, `errorBox`, `noteBox`.
- **Pages:** `BrandHeader` and `Footer` around each, `ContentPage` for texts, `StatusPage` for errors. `BackLink` leads to where somebody came from, `ScrollToTop` back up.
- **Filters:** `filters/FilterRow.tsx` with its title (`NoteTitle`) on the left, `filters/Switch.tsx`, `RangeField`, `Select`. What is always visible and what is advanced: "The page".
- **Explanations:** `Tooltip` opens one on a click, `MissingValue` says why a value is missing.
- **Signs beside a tour:** `NoticeMark`, `WarningIcon`, `RatingNote`, each with a note or a word. The map's lines, patterns and legend: "The page".

## Request flow

```mermaid
flowchart LR
  U[Browser: filters, list] -->|search in the URL| P[Home page, rendered on Vercel]
  U -->|show more| A[/api/tours/]
  U -->|station field| S[/api/stops/]
  U -->|map| K[/api/tours/map/]
  U -->|map tiles| T[swisstopo]
  I[AI assistant] --> X[/api/mcp/]
  P & A & S & K & X --> M[Memory and data cache]
  M -. new version .-> C[(Postgres: tours, travel_rows, weather_days)]
```

1. Filters in memory over the cached tours (activity, grade, stops, ascent, descent; `src/lib/tours/filter.ts`).
2. Travel time from the origin's rows (see "Travel time per tour").
3. Weather and snow at the tour's weather points over the activity's window, rated good / fair / poor (see "Ratings").
4. Sorted, then the first 20 rendered.

The search lives in the URL (`src/lib/tour-search.ts`), and the server renders the first page of the fitting tours into the home page (`src/app/[lang]/page.tsx`, `src/server/search.ts`). "Show more" appends the next 20 from `GET /api/tours` (`src/app/api/tours/route.ts`), the same search answered from the same memory and cache, with no cap.

**Caching, in three layers** (`src/server/search.ts`), so a search usually reads nothing:

1. **Memory of the function instance** (`src/server/memo.ts`): the decoded tours of each activity for the current import, and the decoded travel rows per nightly version, origin and date. With Fluid compute one instance serves many requests, so a warm instance answers from here. The versions are rechecked every minute. Each tour also keeps its last forecast and ratings (`weatherOf` in `src/lib/tours/filter.ts`), the costly part of a search: for 8,000 sample hikes a search took 86 ms without and 4 ms with them (December 2026).
2. **Next's data cache**, shared by all instances and kept across deployments, read when an instance starts cold or a version changes. Vercel bills it per 8 KB read (Hobby: 1,000,000 reads and 10 GB a month) and skips entries over 2 MB, so the tours are cached in a compact form (`src/lib/tours/pack.ts`), and they and the weather points are compressed: about 8,300 ski tours, the largest type once swisstopo's are in, took 3.6 MB as JSON and 1.3 MB as stored (compressed, then base64-encoded) in a test in December 2026. Also cached are the travel rows in their binary form, base64-encoded. The versions are rechecked here every 5 minutes, all from one read of the `meta` table (`src/server/versions.ts`). Next answers with an expired entry, however old, and refreshes it only for the next request, so versions read more than 10 minutes ago are read from the database instead: the first visitor after a quiet night sees the current forecast.
3. **The database**: read once per tour import and activity, and once per nightly version, origin and date (Neon's free plan allows 5 GB of transfer a month).

The CDN can't help the page itself: every filter combination is its own URL, rendered per request. So `src/app/robots.ts` keeps crawlers off the sort and page links (`sort=`, `order=`, `page=`) and off `/api/`.

## The page

- **Loading bar** (`src/app/components/LoadingBar.tsx`): along the top of the window from a click in the header, on a way back or on a favorite's day until the page is there, as pages rendered per request aren't loaded ahead.
- **Filters** (`src/app/components/Filters.tsx`, their state and the URL in `useFilterState.ts`): everything that narrows the list, in one form behind a filter button that shows the count of active filters.
  - **Always visible:** at most four, the ones most people change per search: date, activity, travel time there and back, grade (not for winter hikes, which have none). A new filter goes behind "advanced filters" unless it is used more than one of these.
  - **Advanced filters:** tours without a connection (see "Stops and connection"), length (only for the activities that have one, each with a slider of its own range: a ride of 50 km is common, a hike of 35 km the longest), the style of cross-country trails (classic or skating), ascent, descent, minimum weather and conditions, only tours with a recent report (see "Recent reports"; off by default, and ignored before the first reports run), also tours that a closure blocks (off by default, only on the activities that show closures; see "Trail closures"). For hikes a switch for barrier-free trails (`barrier-free=only`), which enables a slider over their levels for wheelchairs and disables the grade slider meanwhile, as all of them are T1. Neither is hidden, so nothing moves. Whether stops and connections are barrier-free isn't known, and the filter's note says so. Vercel's statistics don't get this filter, as it can hint at someone's health.
  - **Search:** a text field below the panel, also while that is collapsed (`filters/SearchField.tsx`), finds tours by title (as shown or as the source lists it) or target, in the list and on the map: every word typed must be somewhere in them, ignoring case and accents. The tours the filters leave out come after the others, under a heading of their own, each with the filters that do (`leftOutBy`). Below the field are links to the other activities with tours of that name; counting them reads the tours of every activity into memory once per import. The MCP endpoint keeps to the filters. The text is `q` in the URL, isn't remembered, and is cut from the address Vercel's statistics get (`Statistics.tsx`).
  - **Missing values:** a tour without a value passes a filter that is open and no other: any grade, any ascent, any rating. A set conditions filter also lets a tour pass on a day when none of the values its type rates can be known: a winter hike after tomorrow, because only avalanche danger rates it and the bulletin ends there, or a cross-country trail on any day (`conditionsPass` in `src/lib/tours/filter.ts`). The travel time limits only tours with a connection.
  - **Defaults:** stay out of the URL; a filter with a strong default ("good" for weather and conditions) counts as set only when loosened. Values different from the default show as chips that remove them. Date, station and activity (by default ski tours from December to April, else hikes, by the date searched) always have a value and show none. "Reset" is there only with a chip. Parameters the app no longer has are ignored.
  - **Notes:** a filter's title can carry a short note, with a link to the calculations page, in a toggletip that opens on click, tap or Enter, never on hover, so mouse, touch, keyboard and screen readers get the same.
  - **Back and forward:** every change is a step in the browser's history, so Back undoes the last one; moving the same slider several times in a row, or typing on, is one step. Sorting and restoring the remembered filters replace the current step.
- **Remembered filters** (`src/app/components/useRememberedFilters.ts`): every filter except the day and the text searched for is kept in the browser's `localStorage` and restored on a visit whose URL sets none. The season's default activity is kept only with a grade or the barrier-free filter, so it changes with the season. The URL stays the search, so links keep working as sent, and those from the activities' pages (`remember=no`) don't replace the remembered filters until the visitor changes one. Nothing about the user is stored on the server.
- **Intro** (`src/app/components/Intro.tsx`): a dialog with four steps opens on the first visit to `/` and stays away once closed (`intro` in `localStorage`). It doesn't open by itself over a search in the address, nor while the bar at the bottom offers another language. A button in the note above the tours opens it again.
- **Map** (`src/app/components/map/`, MapLibre GL JS): the same tours as the list, all of them at once; the switch above the results puts `view=map` in the URL.
  - **Loaded on demand:** the library (about 415 KB compressed) and swisstopo's tiles load only when the map or a tour's page opens, since the tiles show swisstopo the visitor's IP address and the area in view. So the view isn't among the remembered filters.
  - **Markers:** one per tour at its highest waypoint, with the worse of its two ratings (`worse.ts`), or the only one it has. A tour found by name that the filters leave out has a square, dashed one. Close ones are grouped (`src/lib/tours/clusters.ts`): choosing a group zooms in, or lists its tours when they share one place. When a filter changes, they load while the server still renders the page (`useUpcomingQuery`). They are buttons of the page, not drawings on the map, so they work by keyboard and for screen readers.
  - **Chosen tour:** its line and waypoints from `/api/tours/<id>/geometry`, and a card with its values from `/api/tours/<id>`. `tour=<id>` in the URL opens the map with it chosen, also when the filters leave it out. Choosing another tour changes only the URL (`history.pushState`): neither the page nor the markers are asked for again. The line is drawn before the variants are known, so its color can change once. A map that opens with a tour, here or on its page, stays hidden until its routes are known and then starts there, without loading tiles for another place; only a tour chosen later is flown to. Its waypoints have the icons of the page's table (`waypoints.ts`) and their names, and "Start" and "Ende" stand where it starts and ends, both in one where it returns to its start. Where names would cover each other or a route's number, those of the ends and the summits come first and the others appear on zooming in (`src/lib/tours/name-room.ts`); the same goes for the icons, with a dot in place of a missing one; "Start" and "Ende" are always there. A tour without a line shows its waypoints only, and the card says that the route is missing.
  - **Its variants:** thinner lines beside the chosen tour's, with the map zoomed so that all fit, except one of several days, which reaches much further than the others (`farRoutes` in `src/lib/tours/map-view.ts`): only when it is chosen does the map show all of it. Each has a number and a color of its own, which it keeps when another is chosen and which the card shows before its name (`src/app/components/map/colors.ts`). The number is its place among all variants, from the easiest, with the same grade from west to east by their start, without a grade last; a group of more than seven, the number of colors, is split into even parts, and the map shows the chosen tour's (`src/lib/tours/variant-group.ts`). A variant without a line has its number at its start, as a button. The others' stands on a stretch the other lines don't share (`src/lib/tours/label-places.ts`), so the routes can be told apart without color; the colors also differ for the color-blind, and none is blue like the map's water or as dark as its paths. A click on one, or on its name in the card, makes it the chosen tour; the map stays where it is and the others stay in view, also when the filters leave them out. The card's list is the lines' equivalent for keyboards and screen readers.
  - **Notices:** the closed stretches as a red dashed line over the chosen tour's, and the danger zones with firing that day as red areas below it, here and on the tour's page. The wildlife zones in season, orange with a dashed edge, are only on the tour's page.
  - **All routes in view** (`useLinesInView.ts`): from zoom level 12 on, the other tours with a marker have a thin line each, below the chosen tour's and its variants', in the markers' blue: a gray looks like the map's paths. Further out the lines would cover the map.
    - **Loading:** `/api/tours/lines/<activity>/<x>/<y>` has the lines that touch a tile of one fixed grid (Web Mercator zoom 10, about 27 km wide, `src/lib/tours/line-tiles.ts`), each as a whole. The answer doesn't depend on the filters, so the CDN keeps it; the browser draws only the lines of tours that have a marker. A view needs one to four tiles.
    - **Choosing:** a click on a line chooses its tour; where several share the way, the card lists them, as for tours at one place. The lines aren't reachable by keyboard: the markers and the list have the same tours. A tour without a line has only its marker.
    - **Cost (December 2026):** the lines are simplified to about 10 m. Measured on a local database with 14,500 lines (all of ASTRA's and swisstopo's, and copies of swisstopo's in place of Camptocamp's), the fullest tile has about 470 ski tours, 120 KB compressed, and no tile took more than 40 ms without an index on the lines.
  - **Layers** (`MapLayers.tsx`, `overlays.ts`): on both maps, below the routes. For every activity swisstopo's slopes over 30° and the wildlife rest zones of FOEN and the cantons together with the federal game reserves; in between the routes that fit the activity (`activities` of an entry): the ski routes for ski tours, the snowshoe routes and signposted trails for snowshoe tours, the signposted winter hiking trails for winter hikes, none for cross-country trails (the federal map has none), the hiking trail network for the others. Changing the activity switches off a layer the new one doesn't have. A button under the zoom buttons opens a note with a switch for each and, while it is on, the legend in the source's colors. The note on the rest zones says that not all cantons provide data, so that an empty map doesn't read as "no zones": in December 2026 there was none from AG, AI, BS, GE, JU, NE, SH, TG and ZH. All are off whenever a map opens and aren't remembered, so their tiles load only when asked for. They are pictures only: no rating uses them; the ski and snowshoe routes also have the sections the import leaves out because swisstopo has no name or grade for them (7,528 of 20,244 and 1,503 of 4,282 in December 2026); and the network (swissTLM3D) has paths, not tours, so it is never imported as tours.
  - **Forecast** (`useAreasOnMap.ts`): among the layers, a choice of one weather picture or the avalanche danger, as two colored areas over each other can't be read, below the other layers and only on the days there is a forecast or a bulletin for.
  - **Weather:** offered are precipitation, clouds, gusts and snow depth for every activity, thunderstorms and fog where they are rated, and fresh snow for tours on snow (`weatherLayersFor` in `src/lib/weather/maps.ts`). The hours are the same for every activity, also for alpine tours, whose rating starts at 04:00. The pictures come from `/api/weather-maps/<version>/<date>/<part>/<layer>`, kept by the CDN; one that can't be loaded is reported in the note, as an empty map would look like clear weather. No rating uses them.
  - **Avalanche danger** (`src/lib/avalanche/map.ts`): SLF's warning regions in the colors of the European danger scale with the level as a number, for the activities it rates. Every region is drawn, those without a bulletin gray as not rated, as a gap would look like no danger. The note says that the level is for the whole region, and links SLF's bulletin. The outlines and levels come from `/api/avalanche-maps/<version>/<date>`, kept by the CDN.
  - **Without WebGL or JavaScript:** a note points to the list, which has the same tours.
- **Sorting** isn't a filter. From sm up each column head sorts by its column and a second click reverses the order (`aria-sort`); on phones a column choice and an order button sit above the list (`src/app/components/TourSort.tsx`). Unknown values come last; without travel times for the day, the list is sorted by name.
- **Table:** title, target with its elevation, grade, ascent, descent, travel time, weather and conditions. No stops and no durations. Everything else, also the sources, is on the tour's page.
  - **Target** (`shownTarget` in `src/lib/tours/variants.ts`): the one the variants go by (see `legs`); without it, where a route from place to place ends, as on the signposted stages. A loop without one has the gray icon, whose note gives its highest point.
  - **Narrow screens:** on phones a button in the row opens the values below the title instead of columns; from there up to 900 px target and descent are left to the tour's page, so the table fits a tablet in portrait. With a column for the length, which shows from 768 px, those two need 1024 px.
  - **Only what an activity has:** a value none of its tours can have gets no column, no place on the tour's page and no filter (`hasValue` in `TourDetails.tsx`): winter hikes have no grade, and only the activities with signposted routes a length. One that some of its tours miss stays, with the gray icon.
  - **Rating cells:** an icon whose shape tells the rating apart without color, with a dotted underline, which opens a note with the rating and every reason for it: each cause at the rating's level, where it is worst. It opens like a filter's note, on click, tap or Enter and never on hover, as does the gray icon of a missing value. Cross-country trails, whose conditions are never rated, have the forecast snow depth at the waypoint with the least instead (`snowCm` in `src/lib/weather/tour.ts`), and sorting by conditions lists the most snow first.
  - **Without travel times** for the chosen day, the list shows without them and says why.
- **Closures and firing** (`NoticeMark.tsx`): a tour with a closed stretch or firing on the day has a sign for each beside its title (a barrier in yellow and black, olive crosshairs), in the list and on the map's card. Their shapes differ from the ratings' (`NoticeIcon.tsx`). Their note has the same texts and links as the sections on the tour's page. No rating uses them, and only closures leave tours out (see "Trail closures" and "Firing notices").
- **Title and sources:** the title leads to the tour's page, which links each source with an entry of the tour under "Tour descriptions": first the source whose values are shown, then those of `legs.same_as`. A signposted trail without a page on SchweizMobil links only to swisstopo's map, which describes nothing: the link stands apart as "Source", since the map is where the trail's values can be checked, and without another source's page the section says that there is no description (`TourTitle.tsx`). By name, as no source's terms found allow its logo. swisstopo's routes link to the SAC's page, which for most routes needs a login.
- **Values for the day,** on a tour's page (`TourDetails.tsx`):
  - **At the top:** the same values as the list's, each missing one with the same gray icon and note; with the times its source states, if any (see "Times and lengths"); last the two ratings with their reasons.
  - **Surface** (`Surface.tsx`), only for ASTRA's hikes, cycling and mountain bike tours: a bar with the share of each surface, and the shares and kilometers in words. Like the times, it stays out of the list, the filters, the ratings and the MCP answers. The colors follow the ground and were checked by computer for red, green and blue color blindness (`globals.css`).
  - **Travel** (`WaypointWays` in `Journeys.tsx`): under the waypoints' names. Where the tour starts and ends stand the times of the two journeys the travel time adds up (the nightly rows don't keep the changes in between), or why there is none. Each opens a note with its length, whether it is the one that counts or how many slower ones there are, so the user sees how much room the day has, and a link to it in SBB's timetable. At a waypoint in between with a stop within 200 m, for who cuts the tour short, the way home in the same way, or without one that day a link to SBB's timetable.
  - **Sunrise and sunset** (`SunTimes` in `Journeys.tsx`): below them, sunrise where the tour starts and sunset where it ends, for any day; none where the place isn't known.
  - **Waypoints:** a table of the weather for the morning and the afternoon and the conditions of the day at each waypoint (`tourWeather` in `src/lib/weather/tour.ts`); on a day without a forecast a list of the waypoints alone.
    - **Order:** the order one does the tour: the stored order, along the route's line or estimated as the shortest way (see `legs`); for a tour without one, the start, the other waypoints from lowest to highest, and a traverse's other end last.
    - **Columns:** one for each value the activity's rating uses (see "Ratings"; the columns come from the activity's profile in `src/lib/activities.ts`); on ski and snowshoe tours, winter hikes and cross-country trails also the fresh snow next to the forecast depth.
    - **Sources:** when the forecast was made, and under each name links to a hut's website, MeteoSwiss's forecast, the region's avalanche bulletin and the snow stations. A page that several waypoints share is linked only at the first of them (`waypointLinks` in `WeatherDetails.tsx`).
    - **Marks:** every value that is fair or poor by its limit is marked, also below the rating's level: a tinted, bold cell with the rating read out (`flagged` in `src/lib/ratings.ts`). It has no hover text or note: the rating's note gives the reasons. Only an unmarked weather icon has a title, which names the weather and the waypoint.
  - **Closures,** on the activities that have them: each closure on the day in the source's words, with where it is on the route in kilometers, its document and the federal map. That sentence is the text for the map's dashed line. Without one, a line that says none is reported and that the reports may be incomplete.
  - **Military firing,** only for a tour through a danger zone: each range with the day's zones, times, kilometers and notice (PDF), or that none is announced, or that the notices for the day aren't out yet. For a tour without a line, one of its waypoints has to lie in the zone, and the section says that only those were checked.
  - **Wildlife zones** (`Wildlife.tsx`), only for a ski or snowshoe tour, winter hike or cross-country trail through a zone, or with a waypoint in one: each rest zone or game reserve in season with its rule and season in the source's words, whether it is binding or recommended, the kilometers and the canton's page if there is one; those out of season in one line. Always a link to the federal map, which has the marked ways through the zones, and the cantons whose zones are missing. A tour without a zone has no section, also in those cantons; the calculations page says so. The page never says itself that something is forbidden or allowed: cleared roads and winter trails aren't in the data. The source has its rules in German, French and Italian only, so the English page shows the German ones, marked as German. No sign in the list.
  - **Reports:** the tour's last three reports on Camptocamp, newest first, as a table: the day, linked to the report, the reported difficulty and the reporter's rating of the conditions: the reporter's word, without the icon of the app's own ratings. "Show all reports" loads the others from `/api/tours/<id>/reports`. Without any, or for a tour that isn't on Camptocamp, a line that says so. See "Recent reports".
  - **Layout:** from sm up one row per waypoint, with a group of columns each for the morning, the afternoon and the conditions; the tour descriptions and reports come before the variants and stages, and the waypoints, which take the most space, last. The sections start with the row's values, the weather and conditions ratings as icon and word, whose note gives the reasons as in the list (the map's card shows the same values in the same way), and on phones each waypoint's name has a row of its own above its morning and afternoon.
- **A tour's page** (`src/app/[lang]/tour/[id]/page.tsx`): one tour on one day, to look at closely, bookmark or share, with its values for the day, the map, the variants and the previous and next stages. Above the title stands the tour's type.
  - **URL:** `/tour/<id>` with the day and the station, if they aren't the defaults, and none of the filters. Both can be changed on the page. "Share" (`ShareButton.tsx`), an icon beside the GPX file at the top right (`TourPageTop.tsx`), passes on this link, with the day and a chosen station: with the device's own dialog or, in a browser that has none or refuses it, copied; nothing goes to a third party before the visitor picks an app. The ID is the leg's, which stays the same across imports; an entry that is listed under another one's (`legs.same_as`) redirects there.
  - **Map** (`map/TourPageMap.tsx`): the tour's line and its variants' as on the map of all tours, without those, and its previous and next stages. It is in the layout (`src/app/[lang]/tour/layout.tsx`), so switching to a variant or a stage changes the page and not the map. The legend's checkboxes take the previous or the next stages off it, also for the tours opened from there; it isn't remembered beyond that. Its header has the route as a GPX file, or says which source has none.
  - **Variants:** a table that compares its variants by the values the list has (the descent from 900 px up, ratings with the same notes): tours of any source to the same target and hikes and rides that share most of the way (`src/lib/tours/variants.ts`, see `legs.variants`); with rock and ice climbs the others at the same place. It has those on the map with their number there; "show all" adds the others in the same order (up to 39 at one crag), with a gray number. The map's card lists those on the map with the same values. Not on the SAC's pages alone, because most of them need a login (sampled in December 2026: 6 of 6 of routes to huts were free, 2 of 18 others).
  - **Previous and next stages** (`src/lib/tours/stages.ts`, `StagesTable.tsx`): the tours of its activity that end where it starts, and those that start where it ends (not for climbs), found per request. Whether that is one day or several is for the user to decide. Two tables like the variants', with the same column widths, so that all three line up; "show all" adds those that aren't on the map.
    - **Place:** a hut, summit or pass without a stop within 500 m (one farther away may still serve it, as Felskinn does the Britanniahütte), or the tour's target, also with a stop. In a village or at a station the list would be every tour there, such as all ways up after a descent to the train. The same goes for inns on a road, which the data has as huts: with them, 250 of the SAC's 3,060 ski tours would have a list from a place with a stop, up to 22 long, and Camptocamp has 79 ski tours at the Ristorante All'Acqua alone (December 2026). The same place is within 150 m and 30 m of elevation. A tour there and back can also end at its target, such as a hut, and start there on its way down. A traverse counts only the way it is described.
    - **On the map** (`stageMarks` in `map/colors.ts`): dotted lines for the previous ones and dashed ones for the next, as there are no more colors to tell apart; the edge of their numbers has the same style, and a legend on the map names the styles. The colors go on after the variants'. A tour that is both has its two lines side by side. More than seven are split into even parts like the variants, and buttons below the table choose the part. The map doesn't zoom out for them; their numbers are on the part in view (`shownWithin` in `src/lib/tours/map-view.ts`).
    - **Signposted route:** the stages with the next lower and higher number are always there, also in a village, and as some start a little way from where the last one ended.
    - **Order:** the signposted route's stages, then for the next ones those from the tour's target before those from where it comes back to; at each place loops from there last, those with a stop first, then the easiest. Its variants are left out.
  - **Way back** (`list-place.ts`): to the place one came from, in the browser's memory only: the list with the rows "show more" added, at the tour's row, or the map with the tour chosen. For someone who came by a link, the tours of the same activity.
  - **Search engines:** `noindex`, and links to it are `nofollow`: tens of thousands of pages, each rendered per request, with data the sources publish themselves. `robots.ts` doesn't block them, as link previews read them.
- **Activities' pages** (`src/app/[lang]/tours/[type]/page.tsx`): one per activity, for who looks for such tours with a search engine: the filtered lists all count as the home page there, and on many days an activity's list is empty. So a page has only what is the same every day: a text of its own, the number of tours per main grade and the values shown for the activity (from its profile in `src/lib/activities.ts`). A grade's link lists as many tours as it counts, as it switches off the limits on the day. The footer links them all.
  - **Address** (`src/lib/tour-type-pages.ts`): `/tours/` and the search's `activity` in the plural (`ski-tours`), or as it is without one (`cross-country-ski`, `climbing`, `ice-climbing`).
- **JavaScript:** the controls use it (the filter toggles, appending rows, the back-to-top button). The first page of results renders on the server, so the list shows before the scripts load.

### Languages

German, French, Italian and English. French and Italian address the visitor with "tu" and use the terms of the SAC, SLF and MeteoSwiss. No native reader has checked them (December 2026).

- **Addresses** (`src/lib/i18n/locale.ts`): German has no language in the address (`/tour/1`), the others come first (`/en/tour/1`). `PUBLIC_LOCALES` lists the languages with pages; any other answers 404.
- **Routing:** all pages are in `src/app/[lang]/`. `next.config.ts` rewrites the German addresses to `/de/…` and redirects a visible `/de/…` to `/…`. The two don't loop, as redirects only look at the address asked for. A new page's folder goes into the list there (`src/app/pages.test.ts` checks it).
- **Links to the home page:** every `<Link>` to `/`, also with a query, needs `prefetch={false}`. On Vercel, Next.js 16.5.3 otherwise requests the rewritten `/` about 20 times a second while a page is open (January 2027). It doesn't happen locally; `e2e/home-links.spec.ts` checks the links.
- **The page's language:** pages read it with `pageLocale` (`src/app/page-locale.ts`) and pass the texts on; components in the browser that get none use `useMessages` (`LocaleProvider.tsx`). Every internal link goes through `localePath`.
- **Links to sources** lead to the page in the visitor's language: SLF, MeteoSwiss and SBB by the address the link is built with; the SAC, SchweizMobil and swisstopo's map by `sourcePage` (`src/lib/i18n/source-page.ts`), which `ExternalLink` applies, as the database holds only their German address.
- **Tour titles:** in the visitor's language where the source has one, otherwise as the source lists it, marked with its language (`TitleText.tsx`) unless that isn't known (ASTRA). `legs.titles` holds those in other languages, and `inLanguage` (`src/lib/tours/in-language.ts`) chooses, for `/api/tours` and its files by `lang=`. A Camptocamp title in another language links to the page in it. Whatever is worked out from a title (ends, variants, stages) reads the source's own, so it is the same in every language.
- **Choice:** a menu in the header (`LanguageMenu.tsx`) leads to the same page with the same query. A bar at the bottom (`LanguageSuggestion.tsx`) offers the page in the browser's language, never redirects, and stays away once dismissed or once a language is chosen, which the browser's `localStorage` remembers (`language-suggestion`). Both show only with more than one public language.
- **Long texts:** the calculations, MCP and activities' pages have a file per language next to their `page.tsx`, with what they share in `parts.tsx` or `page.tsx`; a change goes into all of them. The privacy and legal pages are German only: in another language the frame is in that language, with a note, and the canonical address is the German one.
- **Search engines** (`src/app/seo.ts`): each language has its own canonical address; `hreflang` links them, with German for all others.
- **Not found:** `src/app/[lang]/not-found.tsx`, in the address's language; `[...rest]` next to it takes the addresses no other page fits. Without a language in an unknown address, the other languages' texts are below the German.

## Background jobs

```mermaid
flowchart LR
  G[GitHub Actions] -->|weekly| CI[Camptocamp import: routes, GTFS stops]
  G -->|monthly| MI[Mountainbikeland, Wanderland and Veloland imports: signposted routes]
  G -->|monthly| ST[Snowshoe and winter hiking trails imports: signposted trails]
  G -->|monthly| CC[Cross-country trails import: SchweizMobil]
  G -->|monthly| SI[swisstopo import: ski and snowshoe routes]
  G -->|monthly| VF[Via ferratas import: swisstopo, grades from OpenStreetMap]
  G -->|nightly| TT[Travel times: connection scan on GTFS, next 5 days]
  G -->|four times a day| W[Weather: MeteoSwiss forecast files, next 5 days]
  G -->|twice a day| A[Avalanche danger: SLF bulletin, today and tomorrow]
  G -->|twice a day| S[Measured snow: SLF and MeteoSwiss stations]
  G -->|twice a day| R[Reports: Camptocamp outings, last 14 days and once all of each route]
  G -->|daily| C[Trail closures: ASTRA, hiking, cycling and mountain bike trails]
  G -->|daily| F[Firing notices: Swiss Armed Forces, next 10 days]
  G -->|weekly| Z[Wildlife zones: FOEN and the cantons]
  G -->|weekly| L[Links: websites of huts, inns, lifts and cross-country centers]
  G -->|monthly| H[Huts abroad: OpenStreetMap, for the tour imports]
  G -->|on main| M[Database migrations]
  CI --> PG[(Neon Postgres)]
  MI --> PG
  ST --> PG
  CC --> PG
  VF --> PG
  TT --> PG
  W --> PG
  A --> PG
  S --> PG
  R --> PG
  C --> PG
  F --> PG
  Z --> PG
  L --> PG
  H --> PG
  M --> PG
```

Each job writes a new version and switches to it in one transaction, so the site never reads a half-written run. The version it replaces stays until the next run; what only older ones read is removed and vacuumed before the new rows are written, so a table needs room for two versions, not three (`src/server/db/versioned.ts`). Jobs open a database connection only to read and to save, never while they compute: Neon suspends an idle compute after 5 minutes and drops its connections. The Camptocamp import is the exception: it saves each route as it fetches it, so it keeps one connection for the run and uses it every second or so.

### Health check

A failed job notifies only through GitHub's own email, and GitHub disables scheduled workflows in a public repository after 60 days without activity, so a job can stop without anyone noticing. `GET /api/health` reads when each job last wrote its `meta` row and answers 503 once one has missed more than one run (`MAX_AGE_HOURS` in `src/lib/health.ts`: the tours, the wildlife zones and the links to huts and lifts after 8 days, the Mountainbikeland, Wanderland, Veloland, snowshoe trails, winter hiking trails, cross-country trails, swisstopo and via ferratas imports and the huts abroad after 32, travel times after 36 hours, the weather after 15, the avalanche danger, measured snow and reports after 26, the trail closures and firing notices after 52). `.github/workflows/health.yml` polls it daily and fails when it isn't healthy; GitHub then notifies the user who added the workflow or last changed its schedule. Run it by hand under Actions → Data: health check.

### Camptocamp import

Weekly and on demand (`.github/workflows/import-camptocamp.yml`, code in `pipelines/import-camptocamp` and `src/server/sources/camptocamp/`):

1. **Stops:** the stations in the Swiss GTFS `stops.txt` replace `stops`. A stop's ID is its DiDok number, the same number the travel times use.
2. **Routes:** page through Camptocamp's lists of Swiss routes for every activity the import knows (`CAMPTOCAMP_ACTIVITIES` in `src/lib/sources/camptocamp/record.ts`: ski, snowshoe, hiking, via ferrata, mountain climbing, snow and ice, rock and ice climbing), which carry each document's `version`.
   - **Incremental:** fetch the full record only for routes that are new or have a higher version than in `source_records`; mark routes that left the list as withdrawn. A failed run is caught up by the next one. A list that ends before its total fails the run, and so does one that would withdraw more than 5 % of the active routes (at least 50): during a Camptocamp incident that would remove tours that come back with new IDs. When Camptocamp really removed them, a manual run with "allow withdraw" goes ahead.
   - **Titles in several languages:** a record that names more than one of the site's languages (`available_langs`) is fetched a second time with all its texts, about 5 % of them (December 2026).
   - **Monthly full run:** editing a waypoint doesn't change its route's version (checked in December 2026 against Camptocamp's edit histories: routes kept their version through later edits of their access points, summits and huts), so the first scheduled run of each month (and a manual run with `full`) fetches every route again. Such edits are rare: in samples of 40 Swiss waypoints, no access point was edited in three years and one summit was moved in a year, so a month's delay matters little.
   - **Not used:** Camptocamp's change feed (worldwide, all document types, includes user names).
   - **Pace:** one request per second; retries are described in `src/server/sources/camptocamp/client.ts`.
   - **Crags:** then those whose climbs have neither an access point nor a line (`cragsOfClimbsWithoutStart`), stored as kind `crag`, by the same rules. They need the full run too: linking an access point doesn't change a crag's version, and most edits of its text don't either (22 edit histories, December 2026).
3. **Trim:** before a record is stored, its outings, images and every author or user field are dropped (personal data; outings may only be linked). A route keeps its titles, not its texts. A crag keeps only its access points and the language in which it describes the way (`trimCrag`).
4. **Map** (`src/lib/sources/camptocamp/route.ts`, with the places in `places.ts` and their order in `order.ts`):
   - **Tours:** one per activity of the route, with its grade from that activity's own field (mountain climbing and snow and ice routes both become alpine tours, graded on the SAC alpine scale).
   - **Stops:** access points get the stop that serves them (see "Limits" under "Waypoints"), chosen among the 8 nearest (PostGIS) by the stored walks (see "Walks to the stops"). They also get up to two next ones, for days without a connection there (see "Travel time per tour"). The elevations come from the Federal Office of Transport's list; a stop or place without one counts by distance alone. Of several starts of a round trip, only those with a stop are kept, if there are any. The timetable feed lacks some official stops, mostly chairlifts and seasonal buses: 1,662 of 27,467 in December 2026, near 286 of 18,094 starts and ends. Those come from the same list (`stops.has_timetable` is false) and are kept apart (`nodes.untimed_stop_id`): there is no travel time to them.
   - **Waypoints:** the summits, passes, huts (also gîtes, shelters and bivouacs), crags, waterfalls and lakes Camptocamp links to the route, without checking that they lie on it (in a sample of 80 routes, every hut on a route with a track lay on it, 4–21 m away), and those swisstopo names along its line (see "Waypoints"). A crag, or for an ice climb its frozen waterfall, is where the climbing is, often well above the access point. Left out: canyons, campsites, caves, water points and what isn't a place on a tour.
   - **Waypoint order:** along the route line, or estimated (see `legs`).
   - **Left out:** routes with none of the imported activities, and the entries that are only the walk to a crag ("Accès pédestre", 145 in December 2026). 23 of them have a text of their own and a crag with climbs: those 137 climbs link them (`approaches.ts`, `legs.approach_url`). The text itself isn't stored, only whether there is one. A climb with neither a start nor such an entry links its crag's page if that describes the way in 100 characters or more (47 of 82 crags in a sample of December 2026).
   - **Elevations:** a line that goes above 4,810 m has impossible ones (up to 32,768 m on 4 routes in December 2026) and counts as a line without elevations.
   - **Report:** the job summary reports "X of N routes usable", the tours per activity, what they lack, what was left out and how many climbs got a start or a link from their crag's page. `meta.tours` records when the tours were last imported; the page's cache is keyed by it and by `meta.mountainbikeland`, `meta.wanderland`, `meta.veloland`, `meta.snowshoe_trails`, `meta.winter_trails`, `meta.cross_country_trails`, `meta.swisstopo` and `meta.via_ferratas`.
5. **Forecast pages:**
   - **Own page:** each waypoint that is one of MeteoSwiss's local forecast points (the nearest within 300 m and 150 m of elevation, `src/lib/sources/meteoswiss/points.ts`) gets that point's page.
   - **Village page:** other access points get the page of the nearest locality in swisstopo's directory (`src/lib/sources/swisstopo-localities/`), or, where MeteoSwiss doesn't list its name, of MeteoSwiss's nearest village with that postcode within 2 km (Gibswil is Gibswil-Ried); other waypoints get none, since a village's forecast is for the valley.
   - **Checked:** MeteoSwiss names a few places its own way (`src/lib/sources/meteoswiss/forecast-page.ts`), so each page is checked with one HEAD request before it is linked, and again when its place changes or after 180 days (`src/server/sources/meteoswiss/forecast-pages.ts`).

### Mountainbikeland, Wanderland and Veloland imports

On the 2nd, the 3rd and the 9th of each month and on demand (`.github/workflows/import-mountainbikeland.yml`, `import-wanderland.yml` and `import-veloland.yml`, code in `pipelines/import-astra-routes`, `src/server/sources/astra-routes/` and `src/lib/sources/astra-routes/`): ASTRA's signposted mountain bike, hiking and cycling routes, the ones on SchweizMobil. They are three sources with a file each in the same format, so they share their code; what differs is in `ASTRA_SOURCES` (`stage.ts`).

1. **Read:** the workflow downloads the GeoPackage (100 and 130 MB), an SQLite file, and Node's own `node:sqlite` reads its tables `Route`, `Etappe` and `Weg`. A missing column or an unknown value fails the run. It also downloads swisstopo's names (see "Waypoints").
2. **Map** (`stage.ts`): one tour per stage of a long route and per route done in one go: 430 mountain bike tours and 982 hikes in December 2026, 416 cycling tours on 1 January 2027. A route with another way back has a tour for each direction, with its ends in the title. "Etappe" in a title is our word, so it is translated; the names have one form each. In Mountainbikeland, 73 rows without a route are short feeders to a station or lift and are left out.
   - **Start and end:** the line's ends, named as under "Waypoints", with the stage's names as the source's. They make a round trip when they lie together. 420 of the mountain bike tours and 912 of the hikes had a stop within 2 km of their ends; 409 of the cycling tours had one within 1 km.
   - **Waypoints between start and end:** the sources have none, so all of them are read from the line (see "Waypoints").
   - **Highest point:** the line's, marked calculated. Ascent and descent are the source's.
   - **Length and walking times** (see "Times and lengths"): all rows state a length (`DistanzE`, in whole kilometers). All 982 of Wanderland state a walking time (`ZeitStZiE` and `ZeitZiStE`, in hours), 970 of them in both directions; the columns of Mountainbikeland and Veloland are empty. The row of another way back repeats the values of the way out, so its tour gets none.
   - **Surface** (`surface.ts`): the kilometers paved, unpaved, on single trail and unknown, calculated. `Weg` is the network in short pieces with swisstopo's surface each (`BelagTLM`, `IsSTrail`). Nothing links a piece to its routes, but the lines share their vertices: in December 2026 every stretch of all 1,412 tours of the first two had its piece. Nine tenths of Veloland's network are paved. In Mountainbikeland a single trail counts as one whatever its surface; Wanderland marks hardly any, so there the surface counts. Rides by boat, bus or lift (`VerkehrM`) are left out. The other ASTRA files have no surface.
3. **Save:** in one transaction, so a failed run changes nothing. The source's tours, records and links are replaced by the file's; the other sources' stay. The stops come from the Camptocamp import, which chooses every source's stops anew each week, as each new run of the walks does, and gives the new places their forecast pages on its next run.

### Snowshoe and winter hiking trails imports

On the 5th and the 6th of each month and on demand (`.github/workflows/import-snowshoe-trails.yml` and `import-winter-trails.yml`, code in `pipelines/import-astra-winter-trails`, `src/server/sources/astra-winter-trails/` and `src/lib/sources/astra-winter-trails/`): ASTRA's signposted trails in snow. They are two sources with a file each in the same format, so they share their code; what differs is in `TRAIL_SOURCES` (`trail.ts`). December 2026:

- **Snowshoe trails:** 423, of which 221 are SchweizMobil's.
- **Winter hiking trails:** 687, of which 178 are SchweizMobil's.
- **The others** are signposted in the cantons that report theirs. For winter hiking those are AI, AR, BE, BL, GL, GR, JU, LU, NW, OW, SG, SO, SZ, TI, UR, VS and ZG, and Liechtenstein; in the other cantons only SchweizMobil's are known.

1. **Read:** the workflow downloads the GeoPackage (11 and 14 MB), which has one table with a row per trail and no stages. A missing column or an unknown value fails the run. It also downloads swisstopo's names (see "Waypoints").
2. **Map** (`trail.ts`):
   - **Start and end:** the line's ends, a round trip by the same rule as ASTRA's routes (296 snowshoe and 338 winter hiking trails). Many ends (about a third of the snowshoe trails') have only a signpost's number as their name, and a few a code that starts with "_" ("_VZ GR-L_1257_431", "_"); for these the source's name is the first or last place of the trail's description (`BeschreibR`), if that lists several. 414 snowshoe trails have an official stop within 2 km of their ends.
   - **Values:** ascent, descent and highest point are the source's. The other waypoints are read from the line. Only the snowshoe file has a technique level, so winter hikes have no grade (see "Grades").
   - **Length and walking times** (see "Times and lengths"): every trail states a length (`LaengeR`, in kilometers), and all but one a walking time (`ZeitStZiR` and `ZeitZiStR`, in minutes; 0 means none). The time in the other direction is left out where the signs lead only one way (84 snowshoe trails).
   - **Page:** the trail's on SchweizMobil. The 202 snowshoe and 509 winter hiking trails without one link to swisstopo's map, centered on the trail with ASTRA's trails of that kind switched on. The link names no trail, because the map's numbers aren't in the file (they are close to its row numbers, but not the same) and nothing says that they stay.
   - **ID:** SchweizMobil's number, otherwise ASTRA's (`NrR_ID`): some of the cantons' trails have no number of their own, and two share one.
3. **Save:** as for ASTRA's routes, in one transaction.

### Cross-country trails import

On the 8th of each month and on demand (`.github/workflows/import-schweizmobil-loipen.yml`, code in `pipelines/import-schweizmobil-loipen`, `src/server/sources/schweizmobil-loipen/` and `src/lib/sources/schweizmobil-loipen/`): SchweizMobil's cross-country trails, 162 with 1,654 km in December 2026. SchweizMobil publishes them itself, not ASTRA. Their styles are from Switzerland Tourism's API.

1. **Read:** the workflow downloads the GeoPackage (8 MB, written daily). Its table `Route` has a row per trail. A missing column or an unknown value fails the run. It also downloads swisstopo's names (see "Waypoints"). The styles come from Switzerland Tourism's API (MySwitzerland), which has them from SchweizMobil (`src/server/sources/myswitzerland/`): 4 requests, one after the other, as it refuses many at once. An unknown style fails the run, and so does none at all.
2. **Map** (`trail.ts`):
   - **Style:** classic, skating or both, matched by SchweizMobil's number: in January 2027 all 162 have one, 149 both, 9 only classic, 4 only skating.
   - **Way back:** three trails have a second row for it that repeats the values; the first row's line already is as long as stated, so the second is left out.
   - **Line:** in five trails the parts are out of order or turned around, so each part is followed by the next in the file or, if that isn't within 100 m, by the nearest. A gap over 100 m fails the run (the widest has 54 m).
   - **Start and end:** the line's ends, with the source's names; 149 are round trips. All but 7 have a stop of swisstopo's names within 2 km of their ends.
   - **Values:** ascent, descent and length are the source's, the highest point and the other waypoints are read from the line.
   - **Not in the data:** technique, skiing times, and whether a trail is open. The trail's page on SchweizMobil has its state, often changing rooms and rental too, so the tour's page links it for them, and the local website (see "Links to huts and lifts").
3. **Save:** as for ASTRA's routes, in one transaction.

### swisstopo import

On the 4th of each month and on demand (`.github/workflows/import-swisstopo.yml`, code in `pipelines/import-swisstopo`, `src/server/sources/swisstopo-routes/` and `src/lib/sources/swisstopo-routes/`): the ski and snowshoe routes of swisstopo's maps, made with the SAC. The data is updated about once a year.

1. **Read:** the workflow downloads two GeoPackages (20 and 5 MB zipped). Only routes with a page in the SAC's route portal are read: 3,060 ski and 392 snowshoe routes in December 2026. The other lines have neither name nor grade. A missing column or an unexpected value fails the run.
2. **Elevations** (`src/server/sources/swissaltiregio/elevation.ts`): the lines have none that are complete, so each line gets a place every 25 m, with its elevation from swisstopo's model swissALTIRegio. It has a value every 10 m, at least 100 km beyond the border too. It is one GeoTIFF of 10 GB, of which the import reads only the blocks under the routes (about 3,100, one request each, 0.8 GB, in 2 to 3 minutes).
3. **Target:** the data names it and its elevation, but not where it is. It is swisstopo's official place with its name and elevation next to a line, otherwise where a line is as high: its highest place or, for a hut, one of its ends first, then an end within 5 m of its elevation. All routes to the same target (the number in the page's address) share the place, as some lines don't reach it.
4. **Start and end** (`ends.ts`): the SAC's titles name them («Von Schwarzsee nach Jaun») and were right in all 13 tours checked against the SAC's descriptions in December 2026, while some lines leave out the first or last stretch, or show only the way down. But a title may name the village whose lift the tour starts from. In this order:
   - **The place in the title,** if the line ends there, or if it is as far below the top as the stated ascent (within 150 m or 20 %). It is looked up among swisstopo's names within 5 km.
   - **The end of the line** that fits the stated ascent and descent best. If it is too far below the top, the start is unknown (9 routes).
   - **The target,** for a descent: a title such as «Abfahrt nach …», or no ascent stated.
   - **The end** is the start with as much up as down, unless the title says «nach …», and on a line that comes back. Otherwise it is found like the start, by the stated descent; a tour to a hut ends there. It is unknown where the way down isn't drawn (such as the Kronberg from the Schwägalp).
   - **Not covered:** about 14 routes stay wrong or doubtful, for example where the title's place isn't in swisstopo's names as a hut, stop or local name, or where another place nearby has the same name.
5. **Course** (`ways.ts`): the longest way along the line between them. 392 routes are drawn in several parts, for example an approach and a loop, or two starts for one summit; these are joined where they touch. Without a course (a line with a gap, 3 routes), only the target is known.
6. **Map** (`tour.ts`): title "target: route", the route in each language the data has (German 92 %, French 29 %, Italian 16 %, English 9 %, December 2026; the target has one name), linked to its page in the portal. The SAC numbers its huts from 2147000000; another target is a pass or a summit by the named place there. The data doesn't name the ends, so they get swisstopo's name (see "Waypoints"), otherwise "Start" and "Ende". The ascent time is stated for 2,626 of the 3,060 ski routes and 389 of the 392 snowshoe routes, the descent time only for snowshoe routes (389), in minutes (see "Times and lengths"). The files have no length.
7. **Save:** as for ASTRA's routes, in one transaction.

### Via ferratas import

On the 7th of each month and on demand (`.github/workflows/import-via-ferratas.yml`, code in `pipelines/import-via-ferratas`, `src/server/sources/via-ferratas/` and `src/lib/sources/via-ferratas/`): the via ferratas Camptocamp doesn't have, and a grade for those it has without one. swisstopo knows where they are and what they are called, OpenStreetMap how hard they are. The rules were set on the data of December 2026:

1. **Read:** three requests besides swisstopo's elevations.
   - **Lines:** the roads of the type via ferrata (`objektart` 22) in swissTLM3D, from geo.admin.ch's API (140 pieces, 0.25 MB), as the full file has 3 to 5 GB. They have no name there.
   - **Names:** swissNAMES3D's table of lines, in the file every import downloads. A name lies on its piece (within 30 m), and all pieces of one via ferrata share the name's ID, which is the tour's: 81 via ferratas. A piece without a name belongs to one it touches, otherwise it is left out (1).
   - **Grades:** everything with a `via_ferrata_scale` in OpenStreetMap (0.35 MB), except bridges, whose grade says nothing of a way up. "+" and "-" are dropped, and between two grades it is the harder one.
2. **Grade** (`gradesOf`): an entry belongs to the via ferrata of its name whose line it touches, otherwise to the nearest one if at least half of either line is within 50 m of the other. A route's grade (relation) comes before that of its parts, of which the hardest counts. 59 of the 81 have one; the others aren't imported, as some are ladders or secured paths.
3. **Camptocamp's** (`knownAs`): the same one if its line or a waypoint is within 50 m, or within 1.5 km if a word of the names is the same, however spelled. Its waypoint can be a summit or a village 1 km away, while the nearest other via ferrata is 96 m away. That leaves 22 new ones. Of Camptocamp's own, 11 got a grade. Where both have one (28), 15 are the same, 8 differ by one step and 5 by more, mostly where one entry covers several routes.
4. **Map** (`tour.ts`): the pieces joined at their nearest ends, also over a path of up to 300 m between them. The tour starts at the lower end, with swissALTIRegio's elevations. The way there, the way down and the ascent aren't in the data, so the ascent is unknown. The tour links to swisstopo's map.
5. **Save:** as for ASTRA's routes, in one transaction. The grades are records of their own (`source_records`, kind `grade`), also those of the new ones, because the weekly Camptocamp import writes its tours anew; `loadTours` adds them where a tour has none. A run with less than 90 % of the last run's graded via ferratas changes nothing.

Closures aren't covered: many via ferratas are closed in winter, and neither source says so reliably.

### Waypoints

Where a tour's places come from, and what is known of them:

| Question | Source | Code |
|---|---|---|
| Where it starts and ends | Camptocamp: its access points. ASTRA: the ends of the line. Via ferratas: the lower end. SAC: the title, else the line | `camptocamp/places.ts`, `signposted-course.ts`, `swisstopo-routes/ends.ts` |
| What it passes | swissNAMES3D along the line, OpenStreetMap for huts abroad; Camptocamp also links waypoints | `named-places.ts` |
| In which order | The line, else an estimate | `route-order.ts`, `camptocamp/order.ts` |
| What a place is called | swissNAMES3D, else the tour's source | `named-places.ts`, `place-names.ts` |
| How high it is | swissNAMES3D or the tour's source; swissALTIRegio for SAC tours and huts abroad | the imports |
| Which stop serves it | The timetable (GTFS); the Federal Office of Transport's list for stops without one | `src/server/tours/store.ts` |
| Weather | MeteoSwiss's forecast grid, by position and elevation (see "Weather") | `src/lib/weather/points.ts` |
| Link to a forecast | MeteoSwiss's page for the place, else for a start's or end's village (see "Camptocamp import") | `src/server/sources/meteoswiss/forecast-pages.ts` |
| Avalanche danger, measured snow | SLF's regions; SLF's and MeteoSwiss's stations (see "Avalanche danger", "Measured snow") | `src/lib/avalanche/regions.ts`, `src/lib/snow/stations.ts` |
| Closures, firing, wildlife zones | ASTRA, the army, FOEN and the cantons, along the line, else at the waypoints (see "Trail closures") | `src/lib/notices/crossing.ts` |

Paths without a folder are in `src/lib/tours/`, those with a source's in `src/lib/sources/`.

Every source's tours get their waypoints by the same rules (`src/lib/tours/named-places.ts`), from the official names of swissNAMES3D: 33 MB zipped, one file a year (the year is in the workflows' URL), read by `src/server/sources/swissnames/`. A rating is as good as its waypoints cover the route, so they are its ends, its high and exposed places, and enough others to leave no long gap; more would mostly repeat the same forecast. Of a waypoint, the ratings read only the position and elevation, except for ice climbs and thin snow in the valley (see "Ratings").

- **Names:** one rule for every source: swisstopo's name for the same place, otherwise the source's, and only where the source has none, swisstopo's for whatever is next to it. Where swisstopo has several for a place, mostly in several languages, a start, an end or a SAC target has the one its source uses, however spelled ("Ofenpass"). Otherwise it is the official one, in the local language ("Pass dal Fuorn"), also for the places on the way, which a source's tours share. The file lists the names in no order: "Passo del Sempione" comes before "Simplonpass", the official one. Titles stay as their source has them, stops in a journey as the timetable does. The lists of huts from the SAC and OpenStreetMap give only links, no names.
- **Start and end** (`namedEnd`): swisstopo's place with the source's name, among its huts, summits, passes, stops, lift stations and local names (Flurnamen) there; otherwise a hut or summit there with that name spelled another way; otherwise the pass, stop or lift station there; otherwise the source's name. An inn or local name with another name is mostly another place: until December 2026 Arosa was "Zentrum" and the Klein Matterhorn a restaurant. An end the source has no name for (SAC tours, lines without an access point) is the hut, otherwise the summit or pass, the stop or lift station, the local name there. The name doesn't matter for the travel time, which goes by the position (see "Travel times").
- **On the way:** summits, passes, huts and lift stations next to the line and about as high.
- **Highest place:** where the line goes well above every other waypoint, that place is one, under swisstopo's name or a local one, unless a summit or pass of the tour is there: then the line's elevation is wrong. Without either, the page calls it "highest point" (94 of 982 hikes and 75 of 430 rides in December 2026).
- **Gaps:** where a line is far from every waypoint, the stop there is one, otherwise a local name. Few gaps stay (20 hikes, 19 rides and 87 SAC tours, mostly on glaciers and lakes). All stops and local names would give a hike 31 waypoints on average instead of 2.4.
- **One place, one waypoint:** of swisstopo's places next to each other only the first of summit, pass, hut and lift station. Next to a waypoint that only Camptocamp has, swisstopo's is still one, unless both are most likely the same place. A hut that is a start or an end isn't listed again, also when Camptocamp has it twice. Two of its waypoints with the same name and elevation are one place under two types, such as the Anenhütte as hut and pass: the hut stays, else the crag or waterfall a climb needs. A Camptocamp traverse whose line comes back to its start is a round trip, unless its stated ascent and descent differ: then it ends somewhere the line doesn't show. Two points this close are a click on the map, not a line, and show neither end. A route without a type is a traverse only if its stated ascent and descent differ and lead from one of its access points over its highest point to the elevation of another; in December 2026 that were 7 of 1,189. A difference alone isn't enough: many of these hikes go up only, to a lift.
- **Camptocamp's own waypoints:** its summit, pass or hut is swisstopo's of the same kind when that has its name, however spelled, or lies at the same spot. With the same name and elevation it may be farther away, as for 41 of its places. Of its 3,298 Swiss summits, passes and huts with such a point within 200 m, 3,182 have its name. Its crags, waterfalls and lakes stay as they are.
- **Camptocamp's bisses and localities:** waypoints, a bisse with an icon of its own and a locality with that of local names, on about 450 routes, most of which have at most two others. One that is most likely swisstopo's summit, pass, hut or lift station is that place. Where Camptocamp names no start or end, the end of the line is swisstopo's place there, else the summit, pass, hut, waterfall, bisse or locality Camptocamp links there. Where the route has a line, one far from it is left out.
- **swisstopo's targets:** have swissNAMES3D's name where they are found there by name and elevation, as other sources' tours to the same place do ("Gehrihore", not "Gehrihore / Gehrihorn"), otherwise the SAC's. They are a pass or a summit by the place with the target's name, otherwise the nearest as high; a summit without one. A pass that isn't in swissNAMES3D is therefore shown as a summit (16 routes).
- **Huts:** found by their building use; three bivouacs without one in the data (such as the Fusshornbiwak) by their name. swisstopo files staffed mountain huts and remote inns under one use, so the page says "hut or inn". Those below 1,000 m are left out.
- **Huts abroad:** swissNAMES3D ends near the border, so the mountain huts and bivouacs beyond it come from OpenStreetMap: 381 in December 2026. A job of its own stores them on the 1st of each month and on demand (`.github/workflows/huts-abroad.yml`, `src/server/places/huts-abroad.ts`), and the imports read them from there, so none depends on an Overpass server.
  - **Rules:** the same as for swisstopo's huts, except that a source's own name for a start, an end or a hut stays. Camptocamp's own huts abroad therefore stay too, and one that is in both is listed once.
  - **Elevations:** from swissALTIRegio, as for the SAC's routes, because 100 have none in OpenStreetMap. Where they have one, the two differ by 5 m in the median and by more than 50 m for 7 huts (December 2026).
  - **Left out:** those swissNAMES3D has (8 in December 2026), those without a name (17), those closed to the public (`access=no`), and those given up (`abandoned=yes`, 1: a former barracks). `access=private` stays: most of the 12 are club huts with a key to fetch.
  - **Effect:** 44 official tours gained one, 26 huts in all (18 ski and 3 snowshoe tours, 15 hikes, 8 rides). Each import's summary counts its tours.
  - **Checks:** a run that finds fewer than 90 % of the huts before, or more than 50 that swissNAMES3D has (then the Swiss ones are in the answer), fails and changes nothing. After some weeks in December 2026 a refresh had the same 381. Anyone can edit OpenStreetMap, so the job summary names the huts added, removed, renamed and moved.
- **Not used:** swisstopo's lakes, waterfalls, campsites, viewpoints, caves, springs, lookout towers and boulders. They add nothing to a rating, and where they would fill a gap there is nearly always a stop or a local name. Its car parks are mostly those at stations.

#### Limits

How near, in a straight line, and how high places have to be to belong together. Names are compared in `src/lib/tours/place-names.ts`.

| What | Limit | Why | Code |
|---|---|---|---|
| A stop serves a place | 45 minutes on foot; the nearest also 500 m in a straight line, or 2 km if at most 200 m higher or lower, unless its walk is over 2 hours | See "Stops and connection" | `imported.ts` |
| Another stop replaces the nearest | more than 10 minutes shorter on foot | A small gain isn't worth leaving the nearest | `imported.ts` |
| The next stops, if that one has no connection | two within 1 km and 200 m higher or lower, at most 45 minutes on foot, the shortest walk first | Farther ones are often across a valley | `imported.ts` |
| A start or end is swisstopo's place | hut, summit or pass 100 m; stop, lift station or local name 200 m | At 200 m, a tour from a station would start at the summit or inn next to it | `named-places.ts` |
| A place on the way | 100 m, a local name 200 m; 50 m of elevation | A peak above a path isn't on it | `named-places.ts` |
| The highest place is a waypoint | 100 m above every other | Else no waypoint stands for the highest part | `named-places.ts` |
| A gap is filled | 3 km from every waypoint, by a place 1.5 km from its middle | More waypoints would mostly repeat the same forecast | `named-places.ts` |
| Two waypoints are one | 200 m; 1 km with the same name | swisstopo has some passes twice, on the road and on the path | `named-places.ts` |
| Camptocamp's waypoint is swisstopo's | 200 m with its name; 50 m with any; 500 m with its name and elevation (within 5 m) | Another name farther away is mostly a neighbor's, but Camptocamp draws some places far off | `named-places.ts` |
| Two waypoints of Camptocamp's are one | 500 m with one name and elevation (within 5 m) | It lists some places as two types | `camptocamp/places.ts` |
| A SAC tour's target is swisstopo's place | 500 m with its name, else 100 m; 60 m of elevation | The data doesn't say where the target is | `named-places.ts` |
| Camptocamp's line ends at a waypoint, or where it starts | 200 m | Few lines meet it exactly | `camptocamp/places.ts` |
| Camptocamp's line starts at the access point | 1.5 km | It often starts at the stop or the parking lot instead | `camptocamp/places.ts`, `route-order.ts` |
| Camptocamp's waypoint is on its line | 500 m, else the order isn't read from the line; a bisse or locality is left out | A bisse is one point of a channel kilometers long | `route-order.ts`, `camptocamp/places.ts` |
| Camptocamp's tour ends elsewhere, by its stated ascent and descent | more than 100 m apart | A round trip goes up as much as down | `camptocamp/places.ts` |
| A signposted line is a loop | ends 200 m apart | Some are drawn slightly open | `signposted-course.ts` |
| A SAC line is a loop | ends 300 m apart, and at most a quarter of its length | Some lines show only the last few hundred meters | `swisstopo-routes/ends.ts`, `swisstopo-routes/tour.ts` |
| A SAC line ends at the place in the title | 1 km and 120 m of elevation; 2 km if the place fits the stated ascent | The title may name the whole village | `swisstopo-routes/ends.ts` |

Other limits are explained in their own sections: forecast pages ("Camptocamp import"), warning regions, snow stations, notices, huts and lifts, and the same tour or variant ("Data model").

### Weather

At 05:30, 11:30, 17:30 and 23:30 Swiss time, after the ICON-CH2 runs of 00, 06, 12 and 18 UTC are published, and on demand (`.github/workflows/weather.yml`, code in `pipelines/weather`, `src/server/weather/`, `src/lib/weather/` and `src/lib/sources/meteoswiss/icon.ts`):

1. **Points:** every waypoint of a leg of any activity, snapped to 0.01° and 50 m of elevation, so tours sharing a car park or a summit share a point (`src/lib/weather/points.ts`); the imports of December 2026 give swisstopo's and ASTRA's tours about 6,000 such points between their ends, Camptocamp's add about 4,500. The files cost the same for any number of points, so more tours or sources don't touch a limit.
2. **Read** (`pipelines/weather/extract/extract.py`, Python, because reading GRIB2 needs MeteoSwiss's eccodes library). The script writes each point's raw hourly values and derives nothing.
   - **Files:** MeteoSwiss's open data of ICON-CH1 (about 1 km, 33 hours ahead, a run every 3 hours) and ICON-CH2 (about 2 km, 5 days, every 6 hours), control run only, 11 fields, found through the STAC API of data.geo.admin.ch; about 2 GB a run.
   - **Hours:** each hour from midnight today, Swiss time, comes from the latest run that covers it, ICON-CH1 where it reaches.
   - **Cells:** each point gets one grid cell: of the 4 nearest, the one closest to its elevation, since neighboring cells in the mountains can differ by hundreds of meters and 20 km/h of gusts. Only the lightning potential is the highest of the cells within 5 km.
3. **Hourly values** (`src/lib/sources/meteoswiss/icon.ts`):
   - **Temperature:** corrected from the cell's height to the point's (0.65 °C per 100 m; summits often lie 300–600 m above their 2-km cell).
   - **Wind chill:** from the temperature and the wind at 10 m (the wind chill index, JAG/TI, as MeteoSwiss and Environment Canada use it; never warmer than the air).
   - **Lightning potential index:** the highest within 5 km of the point (`LIGHTNING_RADIUS_KM` in the extractor): a deterministic run often places a thunderstorm cell a few kilometers off, and one nearby is a danger already.
   - **Precipitation:** precipitation, of it the rain (precipitation minus snowfall, never below 0), and snowfall (0.7 cm per mm of water, only for the fresh snow shown and the snow icon).
   - **Also:** gusts and snow depth.
   - **Weather code,** derived: thunderstorm from a lightning potential index of 1 J/kg (`THUNDERSTORM_LPI`, not yet calibrated against summer days), snow or rain by intensity, fog when visibility is under 1 km without precipitation, else clear to overcast by cloud cover.
4. **Per point and day** (`src/lib/weather/day.ts`), over each activity's window (08–16, alpine tours 04–16, halves split at 12:00, Swiss time). A day with a missing hour in the window has no value.
   - **Each half:** the most severe weather code, the precipitation of its wettest hour, the strongest gust, the lowest wind chill, the warmest hour and the highest lightning potential.
   - **The day:** the snow depth at the window's start, the snowfall and the rain in the 24 hours before it, and the rain in the 24 hours before those; and whether the 24 hours before the window stayed below 0 °C in every hour (an ice day).
5. **The hours before** (`withEarlierDays` in `src/lib/weather/day.ts`, used by `src/server/weather/run.ts`): MeteoSwiss keeps its files for 24 hours, so a run reaches back to midnight and misses the hours before today's window. A day gets its values while it is tomorrow and keeps them, run after run, as today; no history of our own is stored.
   - **Today:** the run takes today's fresh snow, rain before and ice days in a row from the live version, which computed them while today was tomorrow.
   - **Earlier rain:** each day's earlier rain is the day before's rain before (same window, so the 24 hours line up).
   - **Ice days:** an ice day adds one to the day before's count, up to 7; where the days before aren't counted yet, the count is marked as "at least".
6. **Maps** (`src/lib/weather/maps.ts`): pictures in classes with a color each. Per half day (08–12 and 12–16) the precipitation of the wettest hour, the average cloud cover, the highest lightning potential within 5 km, the strongest gust, and whether an hour has fog; per day the fresh snow of the 24 hours before 08:00 and the snow depth at 08:00.
   - **Grid:** 470 × 312 pixels, about 1 km each, over the area of swisstopo's map. Each has the values of the nearest cell, from the files the points need anyway, so a waypoint's value in the table, from the cell nearest to its elevation, can differ. The rows are spaced in Web Mercator, so the browser only has to stretch the picture.
   - **Not drawn:** wind chill and temperature, as the model's terrain is too coarse for them (the Säntis, 2,502 m, lies in a cell at 1,768 m), and the values that matter at single points only.
   - **Missing values:** a part of the day with a missing hour or value has no picture, as a gap would look like dry, clear weather. Today's fresh snow is the picture of the run before, like the points' values (see 5).
   - **Size:** up to 60 pictures of at most about 32 kB, 580 kB per run (December 2026), so they are in Postgres and need no file storage.
7. **Store:** one row per date and window in `weather_days`, with the values of every point, and the maps in `weather_maps`, under a new version named in `meta.weather`.

The page combines a tour's points when it reads them (`src/lib/weather/tour.ts`), so the pipeline doesn't depend on how tours are filtered or rated.

### Avalanche danger

At 07:15 and 16:15 UTC, after SLF's morning update (08:00 Swiss time) and evening issue (17:00), and on demand (`.github/workflows/avalanche.yml`, code in `pipelines/avalanche`, `src/server/avalanche/`, `src/lib/avalanche/` and `src/lib/sources/slf/`):

1. **Fetch:** SLF's bulletin as CAAML GeoJSON, in German, for midday of today and of tomorrow (`src/server/sources/slf/client.ts`). The evening issue includes a forecast for the day after, so tomorrow has one all day; until the next evening issue it names no avalanche problems, only dry and wet avalanches without elevations or aspects. A day without a valid bulletin is skipped. Then once in each other language (about 2 MB each), only for the regions' names: 51 of 149 have another one in some language (December 2026). If one fails, its pages have the German names.
2. **Parse** (`src/lib/sources/slf/caaml.ts`): per warning region, the level and its subdivision (−, =, +), and the avalanche problems with their levels, elevations and aspects; when SLF gives a morning and an afternoon level, the higher one. Only what the matching needs is kept: problem types and SLF's texts stay in its PDF, so a type SLF adds can't fail a run. Regions without a bulletin are left out.
3. **Regions:** each weather point (see "Weather") gets the warning region it lies in, or the nearest within 1 km for the gaps between SLF's simplified borders (`src/lib/avalanche/regions.ts`). The outlines are stored for the map, rounded to 4 decimals (149 regions, about 25 KB compressed).
4. **Store:** one row per day in `avalanche_days`, under a new version named in `meta.avalanche`. A run without any bulletin stores nothing and fails.

Every point of a tour gets its region's level (`PointDanger` in `src/lib/avalanche/bulletin.ts`, set in `src/lib/weather/tour.ts`), never lowered.

- **No core-zone matching:** the bulletin's problems name the elevations and aspects where the danger is greatest (the core zones), and a problem's level can be lower than the region's. Most Camptocamp routes have no line, so which elevations and aspects a tour crosses isn't known, and matching waypoints to core zones would be a guess that can only err low. The core zones are in SLF's bulletin, linked at the waypoints.
- **Still stored:** the problems are parsed and stored.

### Measured snow

With the avalanche run, at 07:15 and 16:15 UTC, after the observers' morning reading (07:00 Swiss time), and on demand (a second job in `.github/workflows/avalanche.yml`, code in `pipelines/snow`, `src/server/snow/`, `src/lib/snow/`, `src/lib/sources/slf/measurements.ts` and `src/lib/sources/meteoswiss/stations.ts`):

1. **Fetch:** four networks of stations that measure snow depth.
   - **SLF:** the automatic IMIS stations (snow depth every 30 minutes; wind stations and drift gauges left out) and the manual stations (read each morning), from the measurement API's public endpoints: per network the stations and all their measurements of the last 24 hours, in one request each (`src/server/sources/slf/measurements.ts`).
   - **MeteoSwiss:** the automatic SwissMetNet stations (`ogd-smn`, `htoauts0`, every 10 minutes) and the manual stations (`ogd-nime`, `hto000d0`, read at 06 UTC and published a day or two later), from the open data files: the station lists and inventories, then one data file per station near a ski tour, snowshoe tour, winter hike or cross-country trail (`src/server/sources/meteoswiss/stations.ts`).
2. **Match** (`src/lib/snow/stations.ts`): each ski tour, snowshoe tour, winter hike and cross-country trail gets, for each waypoint, the nearest station (in a straight line) with a measurement at most 3 days old, within 5 km and 300 m of elevation. One within reach of several waypoints belongs to the nearest. Listing all gave a tour near Davos nine (December 2026). A MeteoSwiss station that is in both networks (about 35 are) counts once, with the later measurement.
3. **Store:** one row in `snow_measurements` under a new version named in `meta.snow`: the used stations with their latest snow depth and when it was measured, and each tour's stations with their waypoint and distance.

On ski and snowshoe tours, winter hikes and cross-country trails (`isOnSnow` in `src/lib/activities.ts`), the page names the station under the waypoint it belongs to, whatever day is searched, and links each one's snow depth at its source, without repeating the value: MeteoSwiss's measured values (`messwerte.html`, the snow parameter of its network), SLF's White Risk (`whiterisk.ch/<lang>/conditions/measurements/station/<IMIS|BEOB>/<code>`). It is never combined with the forecast and never rated: it is measured at the station, on a flat, sheltered plot, and for today, not the day searched.

### Recent reports

At 05:00 and 17:00 UTC, for the reports of the evening before and of the day, and on demand (`.github/workflows/reports.yml`, code in `pipelines/reports`, `src/server/reports/`, `src/lib/reports/` and `src/lib/sources/camptocamp/outing.ts`). It shares the Camptocamp import's concurrency group, so the two never ask Camptocamp at the same time.

1. **List:** Camptocamp's Swiss outings of every imported activity of the 14 days before today (`/outings?a=14067&act=<activity>&date=<from>,<to>`). The list carries no routes.
2. **Fetch:** each outing not seen before (`/outings/<id>`), one request a second; about 80 on the first run, a few a day after that. An outing's later edits aren't read; one of the last 14 days that is no longer listed was deleted and is dropped.
3. **All reports:** each route with a tour is asked once for all its outings (`/outings?r=<route>&limit=100`, more pages for a few), at most 3000 routes a run (about an hour), so all of about 10,000 after four runs and new routes in the next one. From then on step 1 finds every newer report. One deleted after more than 14 days isn't noticed. In December 2026 Camptocamp had 60,600 Swiss outings.
4. **Keep:** only stated values: the day (its last), the reported difficulty in the field the activity's grade comes from (`gradeOf` in `src/lib/sources/camptocamp/record.ts`), the reporter's rating of the conditions (`condition_rating`), its routes and activities. Never the author, the text or the pictures.
5. **Match:** to the tours of the same route and activity, newest first.
6. **Store:** all of them in `route_reports`, of which a run rewrites only the routes it asked and those with a recent or deleted report; the recent ones and each tour's last three together in one row of `recent_reports`, for the lists, under a new version named in `meta.reports`.

The page counts a report's age from today, whatever day is searched. Outings are CC BY-NC-ND, so they are shown and linked, never summarized or scored: the reporter's rating isn't part of a rating, a filter or the order.

### Trail closures

Daily at 05:10 UTC, after the tour imports, and on demand (`.github/workflows/closures.yml`, code in `pipelines/closures`, `src/server/closures/`, `src/lib/notices/` and `src/lib/sources/astra-closures/`):

1. **Fetch:** ASTRA's closures on the hiking trails, the cycling routes and the mountain bike routes from geo.admin.ch's identify request, in pages of 200 (`src/server/sources/geo-admin/identify.ts`); there is no file. In December 2026: 1,026 on hiking trails and 67 on mountain bike routes, about 7 MB; on 1 January 2027 131 on cycling routes, with the passes closed for winter (Furka, Grimsel, Klausen and others). A run that gets no closures for one of them fails and changes nothing. The source ends at the border, which the page says with the closures: 17 cycling and 9 mountain bike tours run mostly abroad.
2. **Parse** (`src/lib/sources/astra-closures/closures.ts`): only the closed stretches (689 and 38). The other entries are detours: their line is the way around, and a closure with the same title has one (334 of the 727). Title, reason, dates and text stay in the source's words, in all four languages; where one is missing, in German. Phone numbers and email addresses in the texts are dropped, with the line above that names whose they are.
3. **Match** (`src/lib/notices/crossing.ts`): a tour has a closure when its line passes at least 100 m of the closed one, or 80 % of a shorter one, within 25 m. One that only crosses it doesn't. Without a line, only its waypoints are compared, and the page says so. Hiking closures count for hikes, winter hikes, via ferratas, alpine tours, climbs and mountain bike tours, the mountain bike routes' for mountain bike tours only, the cycling routes' for cycling tours, which count no others, and for mountain bike tours (on 1 January 2027, 18 with no other closure followed one, such as the Furka's pass road), none for ski and snowshoe tours and cross-country trails (`closuresOn` in `src/lib/activities.ts`).
   - **Why 25 m:** in December 2026 it gave 221 of the 1,380 official hikes and rides a closure (154 hikes, 67 rides). At 60 m there were 28 more, mostly on a different path beside the closed one. In a sample of 209 Camptocamp routes, 11 of the 190 tours checked had one, all but two of them along the line.
4. **Store:** one row in `trail_closures` under a new version named in `meta.closures`: the closures on a tour and each tour's, with the shared stretch (about 360 kB with the texts in two languages, December 2026).

**In several stretches:** the source splits some closures; those with the same texts are shown as one.

**Which days:** dates that are a plain range count only on those days; anything else ("bis auf Weiteres", "bis Mitte 2027") always counts. Some closures hold only on workdays or are open at weekends, which only their text says. So a closure is shown and never rated, but it leaves a tour out of the list unless the visitor asks for those too (`closed=any`) if it is on the tour's line and no detour is reported (`blocksTour`). A closed trail near a waypoint of a tour without a line doesn't: the tour may not use it (40 of 43 such rock climbs on 1 January 2027). Left out that way were 38 of 505 mountain bike tours and about 5 % of the hikes. Firing and wildlife zones have no such filter: a firing range can often be crossed in the breaks, and a zone on its open routes.

### Firing notices

Daily with the trail closures, as a job of its own (`.github/workflows/closures.yml`, code in `pipelines/firing`, `src/server/firing/`, `src/lib/notices/firing.ts` and `src/lib/sources/vbs-firing/`):

1. **Fetch:** the danger zones of the army's firing ranges with their notices, from the same request as the closures. The dataset's CSV has the same days and times (compared on 28 December 2026: only 6 days without firing were missing in the API) but no outlines, and the file with those is a geodatabase, which needs GDAL.
2. **Parse** (`src/lib/sources/vbs-firing/zones.ts`): per zone its range, name, pages and outline, and the days with firing with their times and PDF. A PDF or page missing in one language is another's, German first. The source marks the other days with `kein_schiessen`; they have no times. Seven of the linked PDFs say the same, day by day. In December 2026: 285 zones, 806 zone days for the next 10 days, 97 of them with firing. The contact's phone number and email address are never read. An unknown format or a run without days fails and changes nothing.
3. **Match:** a tour of any type has a zone when its line passes through it, however briefly, or one of its waypoints lies in it. In December 2026, 386 of 4,832 official tours lead through one, 31 of them through one with firing within the 10 days. In a sample of 209 Camptocamp routes, 3 of 269 tours lead through a zone.
4. **Store:** one row in `firing_notices` under a new version named in `meta.firing`: the zones on a tour, each tour's, and the last day the notices cover (about 230 kB).

The mark, the times and the zone on the map are for the day searched. Firing changes no rating and hides no tour: the notice says when and where one may pass.

### Wildlife zones

Weekly on Tuesdays at 04:50 UTC, after Monday's Camptocamp import, and on demand (`.github/workflows/wildlife.yml`, code in `pipelines/wildlife`, `src/server/wildlife/`, `src/lib/notices/wildlife.ts` and `src/lib/sources/bafu-zones/`). The zones change about once a year; the tours change weekly.

1. **Fetch:** the cantons' wildlife rest zones and the federal game reserves, from the same request as the closures, about 22 requests. Both layers have areas and lines, and the API pages each kind on its own: a page can have more than 200 features, so the next one is asked for by its number, not by what came back.
2. **Parse** (`src/lib/sources/bafu-zones/zones.ts`): name, rule, season, binding or recommended, the canton's addition and page. In December 2026: 43 reserves and 1,146 rest zones, 1,054 of them used. The lines (permitted ways) are skipped. An unknown format or a layer without areas fails and changes nothing.
   - **Cantons** (`cantons.ts`): only those whose terms allow public use. AR, BE, BL, FR, GL, GR, LU, SO, SZ, TI, UR, VS, ZG and Liechtenstein are marked as free use on geodienste.ch, and SG's own terms allow free public apps. Left out are NW and OW (publication needs permission) and VD (its norm 8401 forbids passing data on), 92 zones; no zone of theirs may get into the repo as a fixture either. AG, AI, BS, GE, JU, NE, SH, TG and ZH provide none. The reserves are federal data and used everywhere.
   - **Season:** a plain range such as "20.12. - 30.04." counts on its days, also across New Year (all but 40 rest zones). Anything else ("16.12. bis Ende Skisaison") always counts and is shown as it is.
3. **Match:** like the firing notices, for ski and snowshoe tours, winter hikes and cross-country trails. In December 2026, 838 of the SAC's 3,060 ski routes and 142 of its 392 snowshoe routes lead through a zone, 832 and 140 of them on 15 January.
4. **Store:** one row in `wildlife_zones` under a new version named in `meta.wildlife`: the zones on a tour and each tour's (about 1 MB with the SAC's routes, 0.3 MB in the data cache). The outlines are simplified to about 10 m, but only after the match: with simplified ones 25 more ski routes would touch a zone they pass beside.

Only a tour's page reads them (`searchTourPage`), so a search doesn't load them. They change no rating and hide no tour.

### Links to huts and lifts

Weekly on Tuesdays at 04:20 UTC, after Monday's Camptocamp import, and on demand (`.github/workflows/links.yml`, code in `pipelines/links`, `src/server/places/` and `src/lib/places/links.ts`): one link for each hut, inn and lift station on a tour, for each lift stop that a start or end lacks travel times for, and for each cross-country trail with a center, club or region that has one: a hut's own website where a source has one, and for a lift its own or that of the company that runs it.

1. **Sources for huts, in this order:** OpenStreetMap, Camptocamp, and the SAC's page for the hut. A place gets the next source's link only when the one before has none or its page is gone. In December 2026, before any check of the pages: 747 of 1,346 huts and inns from OpenStreetMap, 25 more from Camptocamp and 9 more from the SAC, together 78 % of the times a tour passes one. Most of the others are inns.
   - **OpenStreetMap:** one request to the Swiss association's Overpass server, whose data is a few days old and ends a little beyond the border. Anyone can edit these addresses, so only http and https ones are taken.
   - **Camptocamp:** the listing of its 502 Swiss huts, then one request for each hut still without a link, as only a hut's own record has the website.
   - **SAC:** swisstopo's file of winter accommodation, made with the SAC; 328 of its 503 entries have the address of the SAC's page.
2. **Match of huts:** an entry is our hut when it is within 200 m and has its name, however spelled, without the words that only say what it is («Chamanna da Grialetsch CAS» is «Grialetschhütte»). Never by distance alone: the Gemmi Lodge stands beside the Berghotel Wildstrubel.
3. **Lifts** (`src/lib/places/lifts.ts`): the official stop within 200 m of the station names the company that runs it (the Federal Office of Transport's list of stops). The sources, in this order, gave 1,172 of all 1,191 lift stations in swissNAMES3D a link in December 2026, after the check of the pages (tours pass 486 of them):
   - **Timetable** (627): `agency_url` of the company whose lifts serve the stop, or the company's other stops, joined over the stop numbers, as the two lists number companies differently. For many companies it is only sbb.ch, which is left out. It comes first as it is matched by stop number: OpenStreetMap first would give 6 stations the website of a neighboring lift or an inn.
   - **OpenStreetMap** (172 more): the website of a lift that ends within 150 m, or the home page of the site that most of the company's other lifts have.
   - **By hand** (373 more): `src/lib/places/lift-companies.ts`, 75 companies that neither source has, or only with an outdated address.
   - **Number 830** is shared by the villages' cable cars in Valais, so none of them gets another's website.
4. **Cross-country trails:** `src/lib/places/ski-centers.ts`, a list by hand by the trail's number, for changing rooms, lockers, rental and the pass: 143 of the 162 trails have one (December 2026). It has the center's or club's page about them where there is one, otherwise theirs or the region's about the trails; none that only describes a route. The page never says itself that a center has lockers.
5. **Check** (`src/server/places/check.ts`): each page is opened, with https first.
   - **Gone** (404, 410, no such domain, or a certificate for another domain, of which browsers warn): a page shown until now stays for one more run, in case it is back, then the next source's takes its place.
   - **Moved** to another site: not shown for a hut, as an expired domain often leads to whoever sells it. Nor for a cross-country trail, as many are clubs' sites. Shown for a lift, as companies change their address: all 15 found in December 2026 were right.
   - **Unclear** (refused, an error, no answer): shown, as some sites refuse every program.
   - The run's summary lists all of them.
6. **Store:** one row in `place_links` under a new version named in `meta.links`: each place's link by node ID, a lift stop's by `stop-` and its number, as the place beside it can be a hut or a summit, and a cross-country trail's by `trail-` and the trail's number. A run that leaves fewer than 80 % of the links before, of huts, of lifts or of cross-country trails, fails and changes nothing.

### Walks to the stops

At the start of the travel times workflow (code in `pipelines/walks`, `src/server/walks/`, `src/lib/walks/`): the shortest walk from each start and end to its 8 nearest timed stops within 3 km, stored in `stop_walks`. They choose the stop, right after the run and with each Camptocamp import (`assignStops`). If the run fails, the travel times are still computed, with the walks there are.

- **Shown** (`src/lib/walks/to-stop.ts`): on a tour's page below each journey, and in the MCP server's details, where the stop is more than 500 m away on foot: distance, ascent and descent in the direction one goes. Where the way back is the way there reversed, the page shows it once. Without a walk, the straight line, named as such. Read with the tour's page (`findTour`), so the cached tours don't grow; the hash is part of that cache's key.
- **When:** only if a start, an end, a stop near one or the edition changed (a hash in `meta.stop_walks`); then all are computed anew, in about a minute.
- **Paths:** the roads and paths of swissTLM3D (2.1 million), read by ranges out of the 3.6 GB file: 517 MB. The edition is in `src/server/sources/swisstlm3d/client.ts`; swisstopo publishes one a year. Left out: motorways, private driveways, via ferratas and closed roads. Nothing of them is stored.
- **Network:** ways meet where their ends have the same position and elevation. A place joins the nearest path within 400 m, and those up to 15 m farther, but no piece of fewer than 200 junctions.
- **Shortest:** by walking time (4.2 km, 300 m up or 500 m down an hour, plus half of the lesser time), averaged over both directions, so the way back is the way there. The time only compares walks; the app never shows it. Walks over 4 hours are left out.
- **No walk:** where no path leads to a stop, such as at glacier stations, and abroad, where swissTLM3D ends.
- **Winter trails aren't added** (December 2026): their lines change no walk to a stop in use by more than 0.1 km, and some cross a frozen lake.
- **Checked** in December 2026: 83 % of 731 distances within 10 % of OpenStreetMap's.

## Travel times

Computed every night and after each tour import, which can bring stops without journeys yet (`.github/workflows/travel-times.yml`, code in `pipelines/travel-times`, `src/server/travel/` and `src/lib/travel/`) for the 5 dates of the forecast (today and the next 4), from each origin to every stop where a tour of an activity the search offers starts or ends, and back; from the stops within 200 m of the other waypoints only back. The logic is pure (`src/lib/travel/`); the pipeline streams the current GTFS feed into flat arrays (only the trips of those dates and the night before) and stores the results.

- **Run time** (on a runner, December 2026): loading the feed takes about 35 seconds and each day about 2.5 seconds with one origin: roughly 1.5 seconds to build the day's timetables, shared by all origins, and 1 second of scans per origin.

- **Method:** the Connection Scan Algorithm (Dibbelt, Pajor, Strasser, Wagner) over the Swiss GTFS feed, as a profile scan (`profile.ts`). It gives exact departure and arrival times, so the page can show the journeys there and back.
- **Changes and walks:** staying on the same trip needs no change time. Changing vehicles at a stop takes the feed's minimum change time (`transfers.txt`), otherwise 2 minutes. Stops close together, such as a station and its bus stop, are joined by short walks.
- **Profiles** (`profile.ts`): for each moment someone can leave the origin, the earliest arrival at every stop; for each moment someone can arrive home, the latest departure from every stop. Per stop and direction only Pareto-optimal connections are kept: none leaves later and arrives no later. A 04:30 that waits an hour to arrive with the 05:40 is dropped.
- **One pass per direction:** the way back is a single scan over the day's connections, latest first: each stop keeps its useful journeys home, each trip the earliest arrival home when staying on board. The way there is the same scan over the timetable with time reversed (`reverseTimetable` in `timetable.ts`). `scan.ts` answers a single departure or arrival time; the tests check that the profile scan gives the same journeys as one such scan per moment, on random timetables.
- **Origins:** the 60 hubs in `src/lib/travel/hubs.ts`. The search starts at Zürich HB (`src/lib/travel/origins.ts`), a neutral starting point, unless the URL names another stop: `from` with its Swiss stop number, which the filters keep and remember like the others. The filters' station field sets it: it suggests stops as you type (`GET /api/stops`), and the journey details name the hub of a journey joined there next to the SBB link. A hub's name comes from the hub list, any other stop's from the `stops` table; a number of no stop counts as none.
- **Legs between stops and hubs** (`hubs.ts`):
  - **Catchments:** each Swiss stop belongs to the catchment of the 3 hubs it reaches fastest that day (shortest journey arriving 04:00–12:00).
  - **Rows:** per hub and date, a "to-hub" row holds the journeys from its catchment's stops to the hub arriving 04:00–12:00, a "from-hub" row those from the hub to them leaving 14:00–01:00. Someone back at the hub before 14:00 gets the first leg after it: too late, never a connection that doesn't exist.
  - **Catchments row:** one more row per date ("catchments", with an empty origin) lists every stop's hubs and the minutes to change at each (`src/server/travel/catchments.ts`, about 95 kB gzipped), so the page needn't read every hub's legs to find a stop's. The catchments depend on all hubs, so a day is reused or computed as a whole.
- **With a bike** (`bike.ts`): for the stops of cycling and mountain bike tours, and for every leg between a stop and its hubs, the journeys once more, on the trips that take one.
  - **Codes:** the feed has the official ones in its non-standard column `hints`, for whole trips: VN no bikes (left out, also if it holds for a part only), VR or VS reservation, VB limited space. The HRDF timetable has them per part of a trip and per day. Should the marks disappear from the feed, no journeys with a bike are stored: tours by bike then have no travel times, and the job's summary says so.
  - **Notes:** a journey carries those of all its trips as bits: may need a reservation, not stated, if there is space. Without a code, PostBus [takes bikes if there is space](https://www.postauto.ch/de/reisen-und-services/reisehinweise-und-reservationen/reisen-mit-velo) and other buses, trams, ships and cable cars count as not stated. Trains without one count as taking bikes: SBB says they go along on many lines and that the timetable marks the trains that need a reservation.
  - **Reservation on InterCity lines** (IC1 to IC81): by SBB's rule for the date, not the feed's mark: from 21 March to 31 October, every day on IC2, IC21, IC5 and IC51, on the others from Friday to Sunday, on Maundy Thursday, Easter Monday, the Wednesday before Ascension, Ascension, Whit Monday and 1 August ([SBB](https://www.sbb.ch/de/reisen-mit-velos), January 2027; to be checked with each new timetable). The marks in the 2027 feed go on after October, don't know the day of the week and are missing on about a third of these trains. Everywhere else the mark counts, which is for the whole trip, so the note says only "may".
  - **Same scan:** it carries a journey's time and notes as one number, the time first, so the notes never change a time; among equally fast ways the lighter notes win.
  - **Rows** ("bike-out", "bike-back", "bike-to-hub", "bike-from-hub", `bike-rows.ts`): they refer to the normal row for stops with the same journeys, so the two are read together. Measured for 10 July 2027, for 825 tours: 87 % of the stops had the same, and a day took 4.4 MB next to 16.3 MB without a bike, and 28 seconds of scans on a laptop.
- **Storage:** one `bytea` per origin, date and direction in `travel_rows`, with the journeys per stop as departure and arrival minutes (`rows.ts`).
  - **Formats:** format 2 stores them as small differences between consecutive journeys, about half the size of format 1. The pipeline writes format 2; the app still reads format 1, which rows stored before December 2026 use.
  - **Versions:** the previous night's rows stay until the next run, because the page may use the live version number for up to 10 minutes after reading it. A row is valid from its `version` through its `last_version`, so a day that didn't change can serve several versions without being stored again.
- **Reusing unchanged days** (`src/server/travel/inputs.ts`): each row keeps a hash of everything it was computed from: the day's whole timetable, also that of the trips that take a bike, the stops behind its numbers, the trailheads, the hubs, the time windows and `TRAVEL_ALGORITHM` in `run.ts`.
  - **Same hash:** when a day's hash for an origin equals the live row's, the run skips the scan and only raises that row's `last_version`. Any timetable change that day, anywhere in Switzerland, computes the day again.
  - **Forcing a run:** raise `TRAVEL_ALGORITHM` when the scan or the row format gives other rows for the same inputs; the workflow's "full" input (`--full`) computes every day once.

### Travel time per tour

`src/lib/travel/tour-day.ts`, from the stored journeys of the chosen day, with the bounds from the activity profile (`src/lib/activities.ts`):

- **Which stop:** the one chosen for the place (see "Stops and connection"), or the next one with a connection that day, there and back each on its own. The next one doesn't count for being faster: that would replace the stop the SAC names on 5 of 29 tours. It counts where the first has no bus that day, one that comes too late, or one that lets nobody on (Guarda, Pitschen, on the way up only). On 28 December 2026 that gave 366 more tours a journey, 106 of them at Bourg-St-Pierre for a bus that is six minutes earlier at the next stop. Without a known walk, the next ones go by the straight line.
- **There:** the shortest journey to the start stop among those arriving by 12:00.
- **Back:** the shortest journey from the end stop among those leaving between 14:00 and 30 minutes after sunset at the tour's end (civil twilight) that get home that night. A way back around noon is one hardly anybody takes after a tour, and a faster one would make the travel time too short; a tour is walked in daylight, so the way back ends shortly after sunset (about 17:10 in December, 22:00 in June).
- **With a bike:** on cycling and mountain bike tours (`withBike` in the profile), only the journeys that take one count, also for the filter and the order. Below each journey the page names its notes, the MCP answers have them as `bike_notes`, and the page links SBB's rules. A journey joined at a hub has the notes of both parts.
- **Shortest, not earliest or latest:** the earliest arrival can mean a night train or an hour's wait. Among equally short journeys, the earliest there and the latest back, so the day keeps the most time between them. The bounds decide which connections count, not when to go.
- **Sunset** (`src/lib/sun.ts`) is calculated from the date and the end's access point with NOAA's solar equations, to about a minute, for a flat horizon: mountains aren't considered. Sunrise at the start is calculated the same way, only to show it.
- **A tour fits the day** when both journeys exist. The travel time is the two added up; the travel-time filter and the default sort use it.

### Scaling to many origins

One profile scan per direction covers one origin and every trailhead, for every departure time, so the cost grows with the number of origins only. Every Swiss stop as an origin (about 25,000) is out of reach; user-chosen home stations go through hubs.

- **Cost per origin** (measured in December 2026): about 15 seconds of GitHub Actions and, with 5,446 trailhead stops, 2.2 MB of rows for 5 days, which Postgres compresses to an estimated 60 %. Only the days that changed since the previous night are computed and stored a second time. The rows grow with the stops: a week earlier, with far fewer, they were a third of that.
- **The limit is storage:** Neon's free 1 GB. The 60 origins took 375 MB of rows for 14 days, so 5 days take about 135 MB, plus the ways home from the stops on the way (the run's summary counts them).

- **Two segments, not chains:** a hub's stored profile already contains every change after the hub (Zürich HB → Bern → Meiringen is one stored journey). A user's way there is home → hub plus hub → trailhead, the way back trailhead → hub plus hub → home, all stored: a hub's scans give the journeys between the hub and every stop anyway, so they also keep those of the stops whose 3 fastest hubs include it. No live call is needed.
- **Joining at the hub** (`src/lib/travel/join.ts`): the first stored journey that leaves the hub after the arrival plus the hub's change time from the timetable (2 to 7 minutes). That is exact whenever the best route passes the hub. The search (`src/server/search.ts`) uses a hub's own rows; for any other stop it reads the day's catchments, its hubs' rows and its own legs, joins them at each hub in a few milliseconds, and keeps the useful journeys, as a stored profile does. Filters and ratings then treat the joined day like an origin's.
- **When it doesn't:** the best route can bypass the hub (a direct S-Bahn from Oerlikon, say). Joining at each of the stop's 3 hubs and keeping the best covers most of that.
  - **Per journey** (December 2026 timetable, 60 hubs, 300 random stops, 800 stops in the Alps): about 77% of joined journeys are as fast as the exact ones, 2% more than 30 minutes slower, 0.6% not found.
  - **Per tour day** (with the join's code, per home stop and trailhead the shortest way there plus back, as the page shows it; 17 December, about 240 stops, alpine stops standing in for trailheads; weighted by each stop's departures): 28% as fast as the exact ones, 64% 1 to 15 minutes slower, 1.5% more than 30 minutes slower, 0.2% not found.
  - **Busy stops** are rarely exact but close: the join changes at the hub with its full change time.
  - **Rural stops** (under 20 departures a day) are exact three times out of four, but 5.5% are more than an hour slower and 2.3% not found, where the best route bypasses all their hubs.
  - **Faster than the scan:** a handful of joined journeys (15 of about a million), because the scan allows one walk between two vehicles: they walk into the hub and out again (from a bus stop through the station to a cable car), both walks from the timetable.
- **Cost, measured** (60 hubs, 14 days, December 2026): about 33 MB of trailhead rows for 2,700 stops (with the next stops about 5,300, so roughly twice that), 84 MB of legs for all 25,800 Swiss stops and 1.3 MB of catchments, before Postgres overhead (about 1.65×); about twice that on a night when the timetable changes. A full run takes about 35 seconds per day on a laptop, so roughly 15 to 20 minutes on a runner; a run that reuses every day takes seconds after loading the feed.
- **Detours:** a joined journey always exists, so it is never faster than the best one: travel times can only come out too long, and the last journey home too early. Where the trailhead lies between home and the hub, the joined trip makes a detour through the hub; the page then names the hub and links the SBB timetable for the real connection.
- **Ready in the code:** the travel time takes journeys as input (`tourTravel`), so a shifted access leg needs no rewrite.

## Ratings

Two ratings per tour and day, weather and conditions, each good / fair / poor, from the forecast at the tour's waypoints over the activity's window (08–16, split at 12; alpine tours, which start at night, from 04). The limits live in each activity's profile in `src/lib/activities.ts`, with the reason for each; the calculations page (`src/app/[lang]/berechnungen/`) shows them per value and what the values mean in practice. This doc names the limits and doesn't repeat their numbers. The app doesn't estimate when you are where (see "Times and lengths").

| Value | Rating | Rated for | Where | Code |
|---|---|---|---|---|
| Thunderstorm (lightning potential) | Weather | Summer tours: hikes, via ferratas, alpine tours, rock climbing, cycling, mountain biking | Every point, each half | `src/lib/weather/rating.ts` |
| Precipitation (wettest hour) | Weather | All | Every point, each half | `src/lib/weather/rating.ts` |
| Gusts | Weather | All | Every point, each half | `src/lib/weather/rating.ts` |
| Wind chill | Weather | All | Every point, each half | `src/lib/weather/rating.ts` |
| Heat (warmest hour) | Weather | Hikes, via ferratas, rock climbing, cycling, mountain biking | Every point, each half | `src/lib/weather/rating.ts` |
| Fog | Weather | All but rock and ice climbing | Every point, each half | `src/lib/weather/rating.ts` |
| Snow depth | Conditions | Ski and snowshoe tours (a need), hikes, via ferratas, rock climbing, cycling, mountain biking (a hazard); shown only on winter hikes and cross-country trails | Every point | `src/lib/conditions/rating.ts` |
| Avalanche danger | Conditions | Ski and snowshoe tours, winter hikes, alpine tours, ice climbing; today and tomorrow | The regions of every point | `src/lib/conditions/rating.ts` |
| Wet ground | Conditions | Hikes, via ferratas, alpine tours, rock climbing, mountain biking | Every point | `src/lib/conditions/rating.ts` |
| Cold spell (ice days in a row) | Conditions | Ice climbing | Waterfalls and crags | `src/lib/conditions/rating.ts` |

Each rating is the worst over its values, points and halves. An activity leaves out a value whose limit is null in its profile.

- **Weather:**
  - **Thunderstorm:** a likely one (lightning potential from 1 J/kg, `THUNDERSTORM_LPI`) is poor; a possible one (above 0) is fair or poor by the profile (poor where you can't get away quickly: via ferratas, alpine tours, rock climbing). The waypoint table shows the lightning potential where thunderstorms count.
  - **Precipitation:** any (from 0.1 mm in an hour, rain or snow) is fair; on rock and ice, via ferratas and alpine tours it is poor; elsewhere the wettest hour decides when it is poor.
  - **Gusts, wind chill, heat:** by limits, set after walking guides (gusts) and Environment Canada's frostbite bands (wind chill), noted in `src/lib/activities.ts`.
  - **Fog:** fair. Cloud alone doesn't count.
- **Conditions:**
  - **Snow depth:** ski and snowshoe tours need snow, so the thinnest decides, but thin snow up to 300 m above the tour's lowest waypoint makes it fair at worst (skis carried from a green valley), whatever the waypoint's kind; a tour without a known start counts it in full; for hikes, via ferratas, rock climbing, cycling and mountain biking it's a hazard, so the deepest decides (whether a road is cleared isn't known); winter hikes show it without rating it, because their trails are prepared and the forecast doesn't know whether one is open, and so do cross-country trails; alpine tours and ice climbing don't rate it.
  - **Avalanche danger:** on days with a bulletin, the highest level of the regions the points lie in (see "Avalanche danger"); level 3 (considerable) is poor: most fatal accidents happen there, and safety depends on the choice of slopes, which the app doesn't see.
  - **Wet ground:** the rain of the 24 hours before the window plus half the rain of the 24 hours before those, the most over the points. Without the earlier 24 hours it rates by the last 24 alone; without any rain before it rates nothing; either way the result's `unrated` says so, and the waypoint table names it.
  - **Cold spell:** the ice days in a row before the window at the tour's waterfalls and crags, where the climbing is (a summit is often hundreds of meters above the ice, an access point below it). A count marked "at least" rates only once it reaches the profile's `goodFromDays`. Without a waterfall or crag, or without a count, `unrated` says so too.
  - **Cross-country trails:** nothing is rated (`ratesNothing`). The forecast knows neither grooming nor machine-made snow, and SchweizMobil's manual (see "Mountain bike tours", page 10) says that the trails run on ground safe from avalanches and are closed in case of danger. At level 3, a rating would make every trail of the region poor, also flat ones. So a trail without snow is listed too; the depth and the link to its state tell.
  - **Not rated:** Camptocamp has no glacier waypoints, so the overnight refreeze on alpine tours isn't rated. Fresh snow over 24 hours and the measured snow depth (see "Measured snow"), on ski and snowshoe tours, winter hikes and cross-country trails only, and the reports (see "Recent reports") are shown, not rated.
- **Filters:** weather and conditions (any, fair, good: at least this good), "good" by default; on days without a forecast they don't apply, nor does the conditions filter to winter hikes on days without a bulletin or to cross-country trails (see "The page").
- **Shown:** as icons in the row, whose notes list the reasons (see "The page"); the row's details give the values per waypoint. Each value that is fair or poor by its limit is tinted there. Without a rating (no forecast for the day or the tour's points, no snow depth, no bulletin for a winter hike) the cell shows a gray icon whose note says why; for a cross-country trail it shows the snow depth.

## Tours

### Start and end

No source links routes to stops. Those of ASTRA's routes and trails are the ends of their lines (see "Mountainbikeland, Wanderland and Veloland imports" and "Snowshoe and winter hiking trails imports"), so are SchweizMobil's (see "Cross-country trails import"), and so are those of swisstopo's (see "swisstopo import" and "Via ferratas import"); Camptocamp's come from the route's access waypoints (`src/lib/sources/camptocamp/places.ts`):

- **Round trip** (out and back, or a loop; also a route that can be done either way, and a route without a type): it starts and ends at the same access point. Camptocamp lists some loops as traverses with one access point. One counts as a round trip if its stated ascent and descent are equal, its line doesn't end elsewhere, no hut is linked and its description ends at the start, by name or in words such as "point de départ" (`comesBack` in `src/lib/sources/camptocamp/direction.ts`); the import stores only whether it does (`returns`). In December 2026 that were 37 tours, each checked against its text. The title isn't used: «Boucle Stutzalp» goes from Splügen to Medels. About 30 others with equal ascent and descent keep an unknown end, as at least four of them end elsewhere.
- **Traverse:** it ends at another access point. The journey goes to the first and back from the last, in the order of the waypoints, also where a tour can be done either way: the title, the table, the ascent and the descent are for that direction. With more than two access points, those between are places it passes, without a journey of their own. Its ends stay its ends also where only a place between has a stop: such a tour has no travel time. Only where the order isn't known are both directions tried, and the shorter travel time counts. Camptocamp doesn't say which end is the start. The first of these that tells decides (`goesBackwards` in `src/lib/sources/camptocamp/order.ts`): a title that names both («Ferden >> Loèche-les-Bains»), or one of them where it is at the wrong end of the order; places with dashes between them («Stalden - Gspon - Saas Fee»), in the title or its prefix; a compass direction («E → W»), after the description where the two ends lie more across it than along it, as it then says which way the summit is crossed; the stated ascent and descent if they fit only one way, or the order in which the description first mentions the waypoints, if it is unambiguous. The import stores that order (`mentioned`), not the text. In December 2026 the title and the description turned around 161 traverses more than ascent and descent alone. With only one end known there is nothing to swap: it counts as the start.
- **Missing access point:** the end of the route's line stands in, else the hut it starts at, and for climbs the only access point their crag's page names (`src/lib/sources/camptocamp/crag.ts`; right within 300 m in 19 of 20 cases, December 2026), else the crag or waterfall itself. Otherwise the start or end isn't known, and the page says so. The title is never read. The job summary counts what tours lack.

### Stops and connection

Every tour of a source is imported; the filters decide what is listed. By default these are the tours that have both of these; one switch (`connection=any`) lists the others too:

- **Stop** (`hasStops` in `src/lib/tours/ends.ts`): at the start and the end. One of the 8 nearest counts up to 45 minutes on foot. The nearest also counts by the straight line, within 500 m, or within 2 km if at most 200 m higher or lower, unless its walk is known and over 2 hours: glacier stations have no walk, and the Britanniahütte must keep Felskinn, 106 of these minutes away. Camptocamp rates the public transport of 1,065 Swiss places: this rule agrees with 996 of them, the straight line alone with 995 (December 2026). The walk is there to choose the right stop: where Camptocamp's directions name it and the two rules differ (6 places), it matches all, the nearest in a straight line none. It misses places reached by a small cable car from the stop, such as Jungu. A round trip needs one stop. This never depends on the day: a stop served only in summer is still a stop.
- **Connection:** there and back that day. It doesn't apply on a day without travel times.

There is no type "stage": any tour can be the stage before or after another (see "Previous and next stages"), and the numbered stages of signposted routes say so in their titles.

A travel time is always there and back, so a tour whose start or end has no stop or isn't known has none. The note at the missing value names each such end, or the stop there without timetable data. Beside the stop, the tour's page links the website of the lift that serves it (see "Links to huts and lifts"), and nothing for a bus: a search on sbb.ch finds nothing for Jochstock, and transport.opendata.ch knew none of the 13 such stops tried in December 2026. Without a stop it links the tour's page at its source, which often says how to get there (e.g. by taxi). With a stop at both ends but no connection that day, they show the way there and back each on its own, the missing one with a link to SBB's timetable.

### Grades

Each tour keeps the source's original grade next to the one shown (`src/lib/grades.ts`), marked "parsed":

- **Ski tours:** Camptocamp's overall grade (`labande_global_rating`, French alpine scale) on the SAC ski scale, which has the same steps: F = L, PD = WS, AD = ZS, D = S, TD = SS, ED = AS, ED4 and above = EX, with "-" and "+" kept. swisstopo's are on that scale already.
- **Letters by language:** the grades are stored with the SAC's German letters, on ski and alpine tours. The other languages show F, PD, AD, D, TD, ED and EX, in Italian MD for TD (`gradeIn`), as the SAC's own data does (`difficulty_fr`, `_it` and `_en` in swisstopo's file, December 2026; it has no tour above SS). The MCP server takes both.
- **Snowshoe tours:** Camptocamp's R1–R5 as WT1–WT5 (WT6 doesn't occur). No official conversion exists, and Camptocamp made its own scale because the SAC's didn't suit it (help article 239491): R1 marked and up to 20°, R2 unmarked and up to 20°, R3 with zigzags, R4 from 30°, R5 long slopes from 35°. The SAC has WT1 and WT2 below 25°, WT3 and WT4 below 30°, WT5 below 35°. In December 2026, 125 graded tours had SAC tours of a single grade to the same summit: R1 (7) had WT1 once, WT2 and WT3 three times each; R2 (61) WT2 26 and WT3 27 times; R3 (51) WT3 34 times; R4 (6) WT4 4 times. swisstopo's are WT grades already, some with "-" or "+", which rank a quarter below or above and belong to their grade in the filter. The signposted trails' technique levels become WT1 (leicht, 256 trails), WT2 (mittel, 145) and WT3 (schwer, 22). No official conversion exists; it comes from reading SchweizMobil's manual (see "Mountain bike tours", page 9) next to the SAC's scale: not steep and mostly safe, moderately steep and exposed in places, often steep and exposed. WT1 and WT2 are equally steep (below 25°), but only WT1 has no avalanche danger, which "leicht" doesn't promise, so it can be WT2. Of the 8 trails that run along one of the SAC's tours to the same target, the 4 easy ones have WT1, WT2, WT2 and WT3- there, the 2 medium ones WT1 and WT2, the 2 difficult ones WT3-.
- **Mountain bike tours:** Camptocamp's downhill grade (`mtb_down_rating`, V1–V5) converted to the singletrail scale (STS): V1–V4 = S0–S3, V5 (S4–S5) = S4. No official conversion exists; it comes from reading Camptocamp's descriptions (help article 922056) next to the STS's. The tour keeps the original grade. Mountainbikeland's technique levels follow SchweizMobil's manual "Schwierigkeitsgrade Langsamverkehr" (2020, page 5): easy (up to S0) = S0, medium (up to S1) = S1, difficult (usually up to S2, exceptionally S3) = S2.
- **Hikes:** Camptocamp's T1–T6 as they are. Wanderland's technique levels follow the same manual (page 3): easy (yellow trail) = T1, medium (white-red-white, T2–T3) = T2, difficult (white-blue-white, T4–T5, none so far) = T4. Its 89 barrier-free trails are T1 whatever their level, which rates them for wheelchairs (December 2026: 19 easy, 55 medium, 15 difficult). `grade_original` keeps it (`handicap-medium`) for the filter and the note at the grade. Such a trail always has an entry of its own, never one behind the same tour (`legs.same_as`), or the filter would miss it (one did: Obersee-Uferweg).
- **Via ferratas:** Camptocamp's K1–K6 as they are, otherwise OpenStreetMap's (see "Via ferratas import"); a note at the grade says so.
- **Cross-country trails:** SchweizMobil's easy, medium and difficult, as words in the page's language. Its manual (see "Mountain bike tours", page 10) rates fitness only, as cross-country trails have no technical grades: easy up to 8 km and 100 m of ascent, medium up to 16 km and 200 m. The note at the grade says so. Blue, red and black are official for downhill pistes only (SKUS), so the page shows no color that could contradict an operator's sign.
- **Cycling tours:** the level of fitness Veloland states (`KonditionE`), in the same words; it has none for technique (`TechnikE` is empty). By length and ascent: on 1 January 2027 easy tours had up to 39 km and 400 m, medium ones up to 60 km and 900 m. 86 are easy, 224 medium and 106 difficult.
- **Winter hikes:** none; ASTRA states no technique level and no scale exists. Their entry in `GRADE_SCALE` (`src/lib/tour-search.ts`) is null, so they have neither a grade filter nor a column for it.
- **One grade each:** a source's grade that covers two counts as the easier one, so the filter has each tour under one grade; the calculations page says that it can be harder.
- **Note:** a converted grade (ASTRA's levels, Camptocamp's R and V) says at the value what the source gives (`convertedFrom`); one from the same steps under other letters (PD = WS) doesn't.
- **Without a grade:** listed as long as the grade filter is open.

### Ascents counted from elsewhere

About 820 of 7,863 Camptocamp day tours state an ascent that is much less than from the start to the highest point (December 2026): the Allalinhorn's 1,100 m are from the Britanniahütte, while the tour starts in Saas-Fee. They often take two days, or use a lift. The stated value stays, also in the filters and the sorting, and a note next to it says from where it is most likely counted (`climbNote` in `src/lib/tours/climb-from.ts`): in the list, on the map's card, on the tour's page, for its variants and in the MCP answers (`ascent_counted_from`).

- **Which tours:** those of Camptocamp whose ascent is more than 150 m and more than 20 % below the height from the start to the highest point. A traverse starts at its first end; of several starts of a round trip, or without a known direction, the highest counts.
- **From where** (`src/lib/sources/camptocamp/climb-from.ts`): the route's lowest point where the ascent leads from there to the highest (within 100 m or 10 %), else a linked hut that fits. Of several huts it is the one the title goes from, or the first the description mentions. By elevation alone it was often the hut where a traverse ends, and a lowest point at its end counts for nothing.
- **Name:** that of the hut or of the waypoint there, else swisstopo's name for a place at that elevation if the text names it too. Without the text it was often wrong: the Lämmerenhorn would get Daubensee, not the Gemmi. The import stores only the name (`climb_start`), not the text.
- **Not known:** then the note says only that the ascent is less than from the start. Of 101 such tours in a random sample, 49 got a name, 24 only an elevation and 28 neither.
- **Lift:** the note says so where Camptocamp's `lift_access` is set.
- **Descent:** it has the same note on a round trip whose descent is as much as its ascent (within 100 m).

### Times and lengths

The app calculates no duration. It shows what a source states, in the values at the top of the tour's page: ascent and descent time in brackets after the meters («810 m (3:30 h)»), walking time as a value of its own. The labels don't name the source: it is the one the other values come from, linked under "Tour descriptions". A time it doesn't state is left out, without a gray icon. Two kinds, which aren't comparable and so have columns of their own in `legs`:

- **Up and down** (`ascent_min`, `descent_min`): swisstopo's and the SAC's times to the target and down from it.
- **From start to end** (`walking_min`, `walking_back_min`, `distance_km`): the walking time of ASTRA's signposted routes in each direction, and their length, also of the bike routes.

The **length** is also in the list, the map's card, the filters and the MCP answers, like the ascent, but only for the activities whose sources state it (`hasDistance` in `src/lib/tour-search.ts`): the signposted hikes, snowshoe and winter hikes, cross-country trails, cycling and mountain bike tours. Where such a tour has none, as most of Camptocamp's and the SAC's, a gray icon says so, and it passes the filter only while that is open.

The **times** stay out of them and the ratings: many tours have none, and sources count differently. The page reads them with the query that finds the tour (`findTour` in `src/server/tours/load.ts`), so the cached tours don't grow. A tour that several sources have shows those of the source whose other values it shows.

In days, the app doesn't say how long a tour takes: only Camptocamp states that, and 8,073 of its 9,856 routes say one day, also long ones (December 2026). A tour that needs several days is rated for the chosen day like any other.

It doesn't estimate a duration. A calculated duration would be trusted as if it were measured, and turning it into a plan (leave, summit, back) would make the app a planner; the user judges whether they make the last journey home. Camptocamp's `calculated_duration` isn't shown either. The `legs.duration_min` column it once had is dropped (migration `0015`).

## Data storage

**Limits:** Neon's free plan ends at 1 GB, and Vercel's data cache skips an entry over 2 MB ("Request flow"). On 30 December 2026 the database had 528 MB, and the largest entry, the ski tours, about 1.3 MB. At 850 MB or 1.7 MB, act before adding data: store less, or move the search's coarse filters into Postgres, so the tours needn't be cached whole. The summaries of the import and weather jobs show the database's size.

### Data model

- `nodes`: access points and waypoints (`POINT_KINDS` in `src/lib/tours/waypoint-kinds.ts`); access points with the stop that serves them and its distance, the stops to try next (`next_stop_ids`), how far the nearest stop is at all, and what is there (`place_kind`: hut, summit, pass, stop, lift station or local name; the page shows its icon); all of them with their MeteoSwiss forecast page, whether it exists, and the locality it is for (none when the page is the waypoint's own).
- `legs`: route segment for one activity: the title as the source lists it with its language, and those in others (`titles`; see "Languages"), kind (day tour now; approach, summit route, crossing, descent later), route type (round trip or traverse: not shown, but the way home and the links between tours need it), whether it goes one way only, grade as shown plus the original and a rank, elevation up and down, the times and the length the source states (see "Times and lengths"), the kilometers on each surface (`surface`; see "Mountainbikeland, Wanderland and Veloland imports"), highest point, where the ascent is counted from if not from its start (`climb_from_m`, `climb_from_name`, `climb_with_lift`; see "Ascents counted from elsewhere"), aspects, source, and the order of its waypoints (`waypoint_order`, node IDs) with how it was found (`waypoint_order_method`). Route lines stay in `source_records`. The order is set at import (`src/lib/tours/route-order.ts`):
  - **Along the line** (`orderAlongLine`, method `line`), where the route has one.
  - **Shortest way** (`orderByDistance`, method `distance`), otherwise: on a traverse from one access point to another, on a round trip back to the start, with ties broken by the least climb wasted (down before the top, up after it). On a traverse, what Camptocamp writes comes before the shortest way:
    - **Ends** (`endPairs`): it lists access points in no order, so with more than two every pair is tried: those with the most ends the title names, and of these the ones as far apart in elevation as the stated ascent and descent, if any are: the closest, and those at most 150 m worse. Where the title says which end is the start or the finish, they must fit that way round.
    - **Places in order** (`titleChain`): the way follows the places a title strings together («Wildstrubel >> Grossstrubel >> Lenk»), and those the description mentions around them if it has at least two of the title's in the same order. The description alone was about as often wrong as right.
- `leg_links`: the source records a leg comes from (source, kind and ID in `source_records`), each with the leg's page there. One per leg. `loadTours` reads a tour's sources and their fetch times from here.
- `legs.same_as`: the leg listed in place of this one, because both are the same tour. No leg is merged into another: each keeps its ID, values and grade, `loadTours` lists the shown one with links to the others, and a match that no longer holds goes with the next import. Found from `leg_lines` at the end of every tour import, in its transaction (`src/server/tours/merge.ts`, rule in `src/lib/tours/same-tour.ts`):
  - **Shown:** the leg of the first source in `TOUR_SOURCES` (`src/lib/tours/sources.ts`): the official ones before Camptocamp, and on SchweizMobil national before regional and local routes. It gives title, type, values, grade and waypoints; from Camptocamp's entry come only the reports.
  - **Same tour:** same activity and route type, each line at least 80 % within 50 m of the other, and a traverse's ends within 1.5 km. A one-way leg never hides the other direction. Camptocamp doesn't say which way a traverse goes, so its traverses may match either way. Legs without a line (about two thirds of Camptocamp's hikes) can't be compared.
  - **Ski and snowshoe tours:** the summit must be the same too: the highest waypoints within 15 m of elevation, and each within 150 m of the other's line. Lines at least 75 % within 100 m of each other are then enough, because tracks in snow vary more than paths. Start, ascent and grade aren't compared: the sources differ in them for the same tour. Two routes of one source stay apart, except a signposted trail that a canton and SchweizMobil both have: with lines 95 % alike it is listed once, under SchweizMobil's number (2 pairs; the next most alike share 85 %). Winter hikes are compared like hikes, because their trails are paths, and with the same 95 % for two trails of the source: no pair reaches it (December 2026; the most alike share 90 %), and those less alike are variants (36 trails have one). Nothing is matched without a line: by start, summit, ascent and grade alone, 20 of 66 matches in a test took another route. In December 2026, 106 of 770 Camptocamp ski tours with a line had a match, about 6 of them with another finish, and 8 of 98 snowshoe tours. 4 of the 423 signposted trails had one among the SAC's snowshoe tours; 4 more run along one but stay listed, because the SAC's goes one way only, comes back where the trail doesn't, or has a highest point 18 m off.
  - **Within a source:** the lowest route number is shown. Two of Camptocamp's routes stay apart, since each has its own reports.
  - **No chains:** a leg is compared only with those shown, so two tours that differ aren't joined through a third.
- `legs.variants`: the IDs of the listed hikes and rides that share most of the way with this one, both ways, found together with `same_as`. They stay tours of their own, with their own values, and link each other as variants. Most variants aren't stored but found when a tour is shown (`src/lib/tours/variants.ts`):
  - **By target:** tours of one activity whose targets are within 150 m and 15 m of elevation, whatever their source; no line needed. The target is the highest waypoint the title names before its colon, otherwise the highest summit, pass or hut. Tested on 4,790 tours whose source states the target (December 2026), 5 got another. A descent that starts at its target is a variant of other descents only, not of the ways up. A signposted route has one only if it isn't a stage and its title names a summit, pass or hut on it: 10 hikes and 1 ride, such as "Sentiero del Monte Generoso". With stages, whose titles name their ends, 3 of 4 more links were wrong. Rock and ice climbs also lead to a crag or an icefall. The others there are climbs of their own, not variants, so they have another heading ("More routes") and come by how close their grade is.
  - **By line:** one runs along the other for at least 80 % of its length, and the other for at least 50 %, within the distance used for the same tour. That covers one that takes a lift where the other walks, or goes on where the other ends. Only hikes, winter hikes, cross-country trails and rides; one-way legs in opposite directions are left out. In December 2026: 44 pairs of hikes and 10 of rides, none of cross-country trails (the most alike share 77 % of one and 52 % of the other).
  - **How many (December 2026):** 6,711 of 8,008 ski tours have variants, 965 of 3,263 hikes, 963 of 1,438 alpine tours and 317 of 925 snowshoe tours. About 1 in 6 ski tours has more than the six listed.
- `leg_access_points`: where a leg can start and end (see "Start and end"); none when neither is known.
- `leg_lines`: a leg's line from each source that has one, in three dimensions, simplified to within 5 m (`src/lib/tours/line.ts`). About half of Camptocamp's lines have no elevations (`has_elevation` false); gaps in the others are filled from the neighboring vertices.
- `leg_points`: the waypoints of a leg; with its access points, they are where the weather and snow are checked.
- `itineraries`: what the UI calls a tour: number of days, start and end stop, aggregates. A day tour is an itinerary with one leg. `itinerary_legs`: day, order, overnight hut.
- `stop_walks`: start or end and stop → distance, ascent and descent on foot, and the minutes that compare walks (see "Walks to the stops").
- `stops` (from GTFS, with the elevation of the Federal Office of Transport's list), `source_records` (raw records as fetched: source, kind, ID, version, payload, fetched, withdrawn), `meta`.
- `travel_rows`: origin, date, direction (`out`, `back`, the legs to and from the hubs, each also with a bike, and the catchments), version → `bytea` with the journeys per stop. `meta.travel` names the version in use and the dates it covers.
- `weather_days`: version, date, window → JSON with the 10 values of each weather point (node). `meta.weather` names the version in use, when it was computed and the dates it covers.
- `weather_maps`: version, date, part of the day, layer → PNG, under the version of `weather_days`.
- `avalanche_days`: version, date → JSON with the levels and problems per warning region, and the region of each weather point (about 75 KB, most of it the weather points); `shapes` has the regions' outlines, read only for the map. `meta.avalanche` names the version in use and the dates it covers.
- `snow_measurements`: version → JSON with the latest snow depth of each station near a ski or snowshoe tour, and each tour's stations. `meta.snow` names the version in use and when it was fetched.
- `trail_closures`: version → JSON with the closures on a tour, in the source's words, and each tour's with the closed stretch of its line. `meta.closures` names the version in use and when it was fetched.
- `firing_notices`: version → JSON with the danger zones on a tour, their days with firing and each tour's zones, with where it is inside. `meta.firing` names the version in use and when it was fetched.
- `wildlife_zones`: version → JSON with the rest zones and game reserves on a tour on snow, in the source's words, and each tour's, with where it is inside. `meta.wildlife` names the version in use and when it was fetched.
- `place_links`: version → JSON with the link of each hut and inn, by node ID, and of lift stops and cross-country trails by their own keys. Apart from `nodes`, so an import doesn't touch it and a new version doesn't change the cached tours. `meta.links` names the version in use and when the pages were checked.
- `huts_abroad`: version → JSON with the huts beyond the border, for the tour imports (see "Waypoints"). `meta.huts_abroad` names the version in use.
- `recent_reports`: version → JSON with the Camptocamp outings of the last 14 days (stated values only), each tour's last three, however old, how many it has once its route is complete, and the routes whose reports are all in `route_reports`. `meta.reports` names the version in use and when it was fetched.
- `route_reports`: Camptocamp route and activity → JSON with all its reports, newest first. Not versioned: a run adds to it.

Values are stored as plain columns; queries put them together as `Sourced` values, with the source and license from the leg's first link in `leg_links` and the as-of time from its record's fetch time.

### Migrations

- **Writing one:** the schema lives in `src/server/db/schema.ts`; `npm run db:generate` writes versioned SQL to `drizzle/` (with the `react-server` condition, because the schema imports `server-only`). Review it and commit it with the schema change.
- **PostGIS:** the first migration enables PostGIS and pg_trgm. drizzle-kit 0.31 drops the SRID of PostGIS columns, so migrations that add one set `geometry(Point, 4326)` by hand; CI checks it.
- **CI** (`migrations` job): checks that the committed migrations match the schema and applies them all from scratch to a `postgis/postgis` service container.
- **Production:** migrated by `release.yml` on every push to `main` after the checks pass (`npm run db:migrate` with the unpooled `DATABASE_URL`); a release deploys only after that.
- **Previews:** each PR gets its own Neon branch, `preview/pr-<number>`, created by CI (`ci.yml`, `preview-database`): a copy of production at that time with the PR's migrations applied, so a PR that changes the schema never touches production data. `.github/workflows/preview-cleanup.yml` deletes it when the PR is closed, once the PR's CI runs have finished or only wait for the approval of a preview deployment (a run still going would create the branch again in its preview jobs, and leftover branches use up Neon's branch limit). Later imports to production don't reach an existing branch.

## Sources

Checked in December 2026; check terms, limits and endpoints again before relying on a source for something new. All are credited on the legal page (`src/app/[lang]/legal/page.tsx`); sources planned for later are in [ROADMAP.md](ROADMAP.md). Tests and builds never contact a source: `fetch` is mocked and fixtures are saved and anonymized.

| Data | Source | Contacted by, when | Access | License / credit |
|---|---|---|---|---|
| Routes, grades, access points, waypoints | [Camptocamp](https://www.camptocamp.org) API v6 | Camptocamp import, weekly | Free, no key | Routes and waypoints CC BY-SA 3.0 |
| Signposted hiking routes | ASTRA, [Wanderland Schweiz](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/95638869-ef86-4e95-ae60-20e84e8dca8c), GeoPackage (`ch.astra.wanderland` on data.geo.admin.ch) | Wanderland import, monthly, 130 MB | Free open government data, no key | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit ASTRA and the cantons |
| Signposted snowshoe trails | ASTRA, [Schneeschuhwandern](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/90eafb62-2eb1-4739-a42e-8c5c68f8cd8b), GeoPackage (`ch.astra.schneeschuhwanderwege` on data.geo.admin.ch) | Snowshoe trails import, monthly, 11 MB | Free open government data, no key | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit ASTRA and the cantons |
| Signposted winter hiking trails | ASTRA, [Winterwandern](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/474c22a1-ad98-4c65-a9b5-b64ae64c3a97), GeoPackage (`ch.astra.winterwanderwege` on data.geo.admin.ch) | Winter hiking trails import, monthly, 14 MB | Free open government data, no key | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit ASTRA and the cantons |
| Signposted cycling routes | ASTRA, [Veloland Schweiz](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/16d16fa3-a416-4e8b-99fc-69c7267f134d), GeoPackage (`ch.astra.veloland` on data.geo.admin.ch) | Veloland import, monthly, 100 MB | Free open government data, no key | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit ASTRA and the cantons |
| Signposted mountain bike routes | ASTRA, [Mountainbikeland Schweiz](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/d4f1ebde-f999-4c56-b4a5-7ec8720a4052), GeoPackage (`ch.astra.mountainbikeland` on data.geo.admin.ch) | Mountainbikeland import, monthly, 100 MB | Free open government data, no key | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit ASTRA and the cantons |
| Official stops, for those the timetable lacks | Federal Office of Transport, `ch.bav.haltestellen-oev`, CSV | Camptocamp import, weekly | Free open government data, no key | [Open use, source must be given](https://opendata.swiss/terms-of-use/#terms_by) |
| Stops, travel times | [opentransportdata.swiss](https://opentransportdata.swiss) GTFS | Camptocamp import (stops), weekly; travel times, nightly | Free, no key (dataset permalink) | Credit opentransportdata.swiss |
| Weather and snow depth | [MeteoSwiss](https://opendatadocs.meteoswiss.ch/e-forecast-data/e2-e3-numerical-weather-forecasting-model) ICON-CH1/CH2, open data (GRIB2 through the STAC API of data.geo.admin.ch) | Weather pipeline, four times a day, about 2 GB | Free open government data, no key; files kept 24 hours | CC BY 4.0, credit MeteoSwiss |
| Background map | swisstopo, national map and its winter version (WMTS `ch.swisstopo.pixelkarte-farbe`, `…-winter`, JPEG tiles in Web Mercator) | The visitor's browser, only while the map is open | Free open government data | Credit "© swisstopo" on the map |
| Slopes over 30°, hiking trail network | swisstopo, WMTS `ch.swisstopo.hangneigung-ueber_30` (tiles up to zoom 17) and `ch.swisstopo.swisstlm3d-wanderwege` (up to 18), PNG tiles in Web Mercator | The visitor's browser, only while the layer is on | Free open government data, no key | As above |
| Cross-country trails | SchweizMobil, [geodata](https://schweizmobil.info/de/geodaten), GeoPackage (`https://data.schweizmobil.ch/gpkg_export/crosscountry.gpkg`) | Cross-country trails import, monthly, 8 MB | Free, no key | Open use, credit «SchweizMobil» |
| Styles of cross-country trails | Switzerland Tourism, [MySwitzerland](https://developer.myswitzerland.io) API (`https://opendata.myswitzerland.io/v1/tours`) | Cross-country trails import, monthly, 4 requests | Free, key, 1,000 requests a day | CC BY-SA 4.0, credit Switzerland Tourism |
| Ski, snowshoe and winter hiking routes on the map | swisstopo with the SAC, WMTS `ch.swisstopo-karto.skitouren` and `ch.swisstopo-karto.schneeschuhrouten`; ASTRA, `ch.astra.schneeschuhwanderwege` and `ch.astra.winterwanderwege` (tiles up to zoom 17), PNG tiles in Web Mercator | The visitor's browser, only while the layer is on | Free open government data, no key | Credit swisstopo, ASTRA and the cantons |
| Wildlife rest zones, federal game reserves | FOEN and the cantons, WMTS `ch.bafu.wrz-wildruhezonen_portal` and `ch.bafu.wrz-jagdbanngebiete_select` (tiles up to zoom 18), PNG tiles in Web Mercator | The visitor's browser, only while the layer is on | [Free under fair use](https://www.geo.admin.ch/de/allgemeine-nutzungsbedingungen-bgdi) (about 20,000 users a day in a web app), no key | Credit FOEN and the cantons |
| Ski and snowshoe routes | swisstopo with the SAC, GeoPackages (`ch.swisstopo-karto.skitouren` and `ch.swisstopo-karto.schneeschuhrouten` on data.geo.admin.ch) | swisstopo import, monthly, 25 MB | Free open government data, no key | [Open use](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices), credit swisstopo |
| Elevations along those routes and via ferratas, and of huts abroad | swisstopo, [swissALTIRegio](https://www.swisstopo.admin.ch/en/height-model-swissaltiregio-20240405) (`ch.swisstopo.swissaltiregio`), GeoTIFF read in parts | swisstopo import, monthly, about 3,100 requests, 0.8 GB; huts abroad run and via ferratas import, monthly | Free open government data, no key | As above |
| Via ferratas | swisstopo, swissTLM3D (`ch.swisstopo.swisstlm3d-strassen`, geo.admin.ch API); their names from swissNAMES3D | Via ferratas import, monthly, 1 request, 0.25 MB | Free open government data, no key; fair use | As above |
| Grades of via ferratas | [OpenStreetMap](https://www.openstreetmap.org/copyright), Overpass server of the Swiss association (`overpass.osm.ch`) | Via ferratas import, monthly, 1 request, 0.35 MB; the server refuses the same query again within minutes | Free, no key | ODbL 1.0, credit "© OpenStreetMap contributors" |
| Walks to the stops | swisstopo, swissTLM3D (`ch.swisstopo.swisstlm3d`), shapefile of the roads and paths | Travel times workflow, 517 MB, only when a place or stop changed | Free open government data, no key; fair use | As above |
| Names of summits, passes, huts, stops, lift stations and places | swisstopo, swissNAMES3D (`ch.swisstopo.swissnames3d`), CSV | Every tour import, 33 MB | Free open government data, no key | As above |
| Localities | swisstopo, Amtliches Ortschaftenverzeichnis mit PLZ (WGS84 CSV) | Camptocamp import, weekly | Free open government data | Credit swisstopo |
| Local forecast points | MeteoSwiss open data, `ogd-local-forecasting_meta_point.csv` | Camptocamp import, weekly | Free open government data | CC BY 4.0, credit MeteoSwiss |
| Avalanche danger | [SLF](https://www.slf.ch) bulletin, CAAML GeoJSON (`https://aws.slf.ch/api/bulletin/caaml`) | Avalanche pipeline, twice a day | Free, no key | CC BY 4.0, credit SLF |
| Measured snow depth, SLF | [SLF](https://www.slf.ch) measurement API, public endpoints (`https://measurement-api.slf.ch/public/api`): IMIS and manual stations, last 24 hours | Snow pipeline, twice a day, 4 requests | Free, no key; registration (`data@slf.ch`) recommended to hear of changes; SLF asks not to call it from user requests | CC BY 4.0, visible credit SLF with a link to `www.slf.ch` |
| Measured snow depth, MeteoSwiss | MeteoSwiss open data, `ogd-smn` and `ogd-nime` (station lists, inventories, one file per station) | Snow pipeline, twice a day, one request per station near a ski tour, snowshoe tour, winter hike or cross-country trail | Free open government data | CC BY 4.0, credit MeteoSwiss |
| Trail closures | ASTRA and the cantons, closures on [hiking trails](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/b440815a-07e5-48db-959d-cb2ca4458f3a), [cycling routes](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/c1293eab-eeb0-45a5-b79f-0909129c7e5a) and [mountain bike routes](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/fa5f0dfb-162f-4b83-828c-7b880ad5e972) (`ch.astra.wanderland-sperrungen_umleitungen`, `ch.astra.veloland-sperrungen_umleitungen`, `ch.astra.mountainbikeland-sperrungen_umleitungen`), geo.admin.ch API | Closures pipeline, daily, 8 requests, 8 MB | Free open government data, no key; fair use | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit ASTRA and the cantons |
| Firing notices | Swiss Armed Forces, [danger zones and firing notices](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/49b2cd7e-8513-4c8f-b3e6-ca8cd922b1cc) (`ch.vbs.schiessanzeigen`), geo.admin.ch API | Closures workflow, daily, 2 requests, 1 MB; the source updates nightly | Free open government data, no key; fair use | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit the Swiss Armed Forces |
| Wildlife zones on a tour | FOEN and the cantons, [wildlife rest zones](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/4a0c8bc7-89d1-484e-a34a-454a31267c41) and [federal game reserves](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/35f25047-ea29-4422-9497-3dac46e00eb9) (`ch.bafu.wrz-wildruhezonen_portal`, `ch.bafu.wrz-jagdbanngebiete_select`), geo.admin.ch API | Wildlife workflow, weekly, about 22 requests, 15 MB | Free, no key; fair use | Reserves: open data, credit FOEN. Rest zones: per canton, on [geodienste.ch](https://www.geodienste.ch/services/wildruhezonen); the federal record states no terms for reuse, and a FOEN description of 2018 reportedly says "by agreement with the data owners" (not seen). Credit FOEN and the cantons |
| Huts beyond the border | [OpenStreetMap](https://www.openstreetmap.org/copyright), Overpass server of the Swiss association (`overpass.osm.ch`) | Huts abroad run, monthly, 1 request, 0.2 MB | Free, no key | ODbL 1.0, credit "© OpenStreetMap contributors" |
| Websites of huts, inns and lifts | [OpenStreetMap](https://www.openstreetmap.org/copyright), Overpass server of the Swiss association (`overpass.osm.ch`) | Links run, weekly, 2 requests, 9 MB | Free, no key | ODbL 1.0, credit "© OpenStreetMap contributors" |
| Websites of huts | [Camptocamp](https://www.camptocamp.org) API v6, waypoints | Links run, weekly, up to a few hundred requests, one a second | Free, no key | CC BY-SA 3.0, credit Camptocamp |
| The SAC's hut pages | swisstopo with the SAC, GeoPackage `ch.swisstopo.unterkuenfte-winter` on data.geo.admin.ch | Links run, weekly, 0.3 MB | Free open government data, no key | [Open use](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices), credit swisstopo |
| Which company runs a lift | Federal Office of Transport, official stops (`ch.bav.haltestellen-oev`), CSV | Links run, weekly | Free open government data, no key | [Open use](https://opendata.swiss/en/terms-of-use#terms_by), credit the Federal Office of Transport |
| Websites of lift companies | [opentransportdata.swiss](https://opentransportdata.swiss), GTFS feed (`agency.txt`) | Links run, weekly | Free, no key | Credit opentransportdata.swiss |
| Whether these links work | The websites themselves | Links run, weekly, each page once | Public pages | Nothing is kept of them |
| Recent reports | [Camptocamp](https://www.camptocamp.org) API v6, outings | Reports pipeline, twice a day: the lists, each new outing and once all of each route | Free, no key | Outings CC BY-NC-ND 3.0: shown and linked only |
| Local forecast pages | MeteoSwiss (linked, not read) | Camptocamp import: one HEAD request per new place, again after 180 days | Linking | Credit MeteoSwiss |

### Source links

Every displayed value is a `Sourced<T>`: value, source name and URL, as-of time, license, and method (stated, parsed, calculated). Links are plain links: nothing is sent to a third party until the user clicks. A source the legal page credits needn't be named next to each value, but when a table holds values from several sources, its as-of lines name each one.

| Value | Link |
|---|---|
| Route, grade | Camptocamp route, or the route's or stage's page on SchweizMobil (`schweizmobil.ch/de/mountainbikeland/route-<number>/etappe-<number>`, `…/wanderland/…`, `…/veloland/…`; it answers 200 for a page that doesn't exist too, so check an address in a browser), for a snowshoe or winter hiking trail `…/schneeschuhwandern/route-<number>` or `…/winterwandern/route-<number>`, for a cross-country trail `…/langlaufen/route-<number>`, or swisstopo's map (`map.geo.admin.ch/#/map?…&layers=ch.astra.schneeschuhwanderwege` or `ch.astra.winterwanderwege`), or its page in the SAC route portal (`sac-cas.ch/de/huetten-und-touren/sac-tourenportal/<target>/…/<route>`, from the data) |
| Travel time | Timetable from opentransportdata.swiss (calculated); each journey links SBB's timetable at that connection (`src/lib/travel/sbb-link.ts`, the format sbb.ch itself shares: the one in SBB's guide "Deep Linking SBB Fahrplan" ignores date and time) |
| Weather, snow | Under the waypoint table, one line per source: «Prognose MeteoSwiss vom …», when the forecast was made. Under each waypoint's name, its MeteoSwiss forecast: its own page, or for a start without one its village's («Prognose Andermatt») |
| Reports | Each report links its outing on Camptocamp |
| Trail closures | Each closure its own document or page, if it names one, and its place on the federal map; one line with when they were fetched |
| Firing notices | On a day with firing, the notice as a PDF; the range's page with all its notices where there is no PDF, and on days without firing |
| Wildlife zones | The canton's page or document, or FOEN's for a reserve, if the source names one; the federal map with both layers at the tour; one line with when they were fetched |
| Measured snow | Under the waypoints in the table, each station by name, linked to its snow depth at MeteoSwiss or on SLF's White Risk (its page says when it measured) |
| Huts and inns | Under the name in the waypoint table, its own website («Website») or the SAC's page («SAC-Hüttenseite»); the legal page credits where the address comes from |
| Local websites of cross-country trails | On the trail's page, under "Tour descriptions", by its site's name |
| Avalanche danger | Under the waypoint table: «Lawinenbulletin SLF vom …», when it was published. Per waypoint, on activities that rate it, the danger column shows its region's level; SLF's problems and texts are left to its PDF. Under each waypoint's name, unless one above links it already, its region's bulletin as SLF's PDF (`aws.slf.ch/api/bulletin/document/regional/<lang>/<region>`, `src/lib/sources/slf/bulletin-link.ts`), only on days with a bulletin, since the PDF is always the latest |

### Camptocamp

API: `https://api.camptocamp.org`. Area 14067 is Switzerland.

- **Routes in Switzerland** (December 2026; one route can have several activities): ski tours 5,048, hiking 2,462, mountain climbing 856, high tours (`snow_ice_mixed`) 792, snowshoe 541, via ferrata 63.
- **Durations:** not used (see "Times and lengths"). `durations` is the list of possible lengths in days (`"1"` … `"10"`, `"10+"`), `calculated_duration` is in days and only on routes saved recently (14 of 75 sampled).
- **Geometries:** GeoJSON strings in Web Mercator (EPSG:3857), converted to WGS84 on import.
- **`route_types`:** `return_same_way`, `loop`, `loop_hut`, `traverse`, `raid`, `expedition` (several possible).
- **Coverage, sample of 75 Swiss ski and snowshoe routes:** 64 have an access waypoint, 72 have `height_diff_up`; 88 % of ski tours have `labande_global_rating`, 94 % of snowshoe tours `snowshoe_rating`. `public_transportation_rating` is "unknown service" on every one, so the stop is derived from the access point.
- **Outings** are CC BY-NC-ND and contain author names: the import drops them from routes; the reports run keeps only an outing's stated values (see "Recent reports"). The list (`/outings?a=…&act=…&date=<from>,<to>`) gives no routes, the record (`/outings/<id>`) does. In the 14 days to December 16, 2026: 71 Swiss ski outings and 1 snowshoe outing.

### Public transport (opentransportdata.swiss)

The official open data platform for Swiss public transport, run by SBB (SKI+ team) for the Federal Office of Transport. It covers all operators, including PostBus and the cable cars in the official timetable.

- **GTFS feed:** published per timetable year (`timetable-<year>-gtfs2020`) and updated during the year; next year's appears in autumn. Both the travel times and the Camptocamp import's stops take the timetable in force today, next year's only from its `feed_start_date` (`scripts/download-gtfs.sh`). The December 2026 feed: `stop_times.txt` 1.6 GB, `trips.txt` 170 MB, `transfers.txt` (minimum change times between stops) 150 MB, `frequencies.txt` for a few lifts and shuttles.
- **Not used:** SBB's own APIs are business offers with a contract; transport.opendata.ch is an unofficial community API.

### Weather (MeteoSwiss's ICON-CH1/CH2 open data)

- **Models:** ICON-CH1 (about 1 km grid) for about the next 1.5 days, then ICON-CH2 (about 2 km) up to day 5, hourly; collections `ch.meteoschweiz.ogd-forecasting-icon-ch1` and `-ch2`. No global model, so there is no forecast after day 5. One GRIB2 file per run, hour and field; the control run's single-level files are up to 2.2 MB (CH1) and 0.6 MB (CH2). The grid is MeteoSwiss's own triangular one; each model's horizontal-constants file has the cells' coordinates and terrain height.
- **Publishing:** a run is published about 2 hours after it starts and kept for 24 hours.
- **Fields:** no weather code; thunderstorms come from the lightning potential index, fog from visibility. Checked in December 2026 against Open-Meteo, which serves the same models: with the same grid cell, temperature agrees to about 0.1 °C, precipitation to 0.01–0.03 mm an hour, gusts to about 2 km/h (medians). Open-Meteo's weather code for these models never says fog, even at visibilities under 1 km.
- **Local forecast pages:** a summit, pass, hut or start that MeteoSwiss knows by name at `meteoschweiz.admin.ch/lokalprognose/<name>.html`, other starts at their locality's `…/lokalprognose/<locality>/<postcode>.html` (with an address of its own in each language). On phones the link may open the MeteoSwiss app; that is MeteoSwiss's doing and not documented.

## API endpoints

| Endpoint | Access | What it does |
|---|---|---|
| `GET /api/tours` | Public | One page of the home page's results, for "show more"; answered from memory and the data cache, no third-party API |
| `GET /api/tours/map` | Public | Every tour of the same search as a marker for the map: its title, highest waypoint and two ratings (`searchMarkers`); answered like `/api/tours` |
| `GET /api/tours/lines/<activity>/<x>/<y>` | Public | The lines of an activity's tours in one tile of the map's grid, simplified and without elevations, with their tour IDs (`loadTourLines` in `src/server/tours/geometry.ts`); the activity as in the home page's URL. One database read, then cached by the CDN for a day; 404 without a read for an unknown activity or a tile outside Switzerland |
| `GET /api/weather-maps/<version>/<date>/<part>/<layer>` | Public | A weather map as a PNG: `morning`, `afternoon` or `day`, and a layer of `src/lib/weather/maps.ts`. The version is the forecast's, so an answer never changes; the CDN keeps it for a day |
| `GET /api/avalanche-maps/<version>/<date>` | Public | Every warning region's outline with the day's danger level, null where SLF rates none. Kept by the CDN like the weather maps |
| `GET /api/tours/<id>` | Public | One tour of the same search with its values for the day, for the map's card; 404 when the search doesn't find it. Answered like `/api/tours` |
| `GET /api/tours/<id>/geometry` | Public | One tour's line, if its source has one, and its waypoints, as a `Sourced<T>` (`src/server/tours/geometry.ts`); one database read, then cached by the CDN for a day |
| `GET /api/tours/<id>/gpx` | Public | The same as a GPX file to download (`src/lib/tours/gpx.ts`), with the elevations its source gives, its page and its license; 404 without a line; cached likewise |
| `GET /api/stops?q=` | Public | Up to 8 Swiss stops matching what was typed into the station field (`src/lib/travel/stop-search.ts`), from the stop names the search reads once a day; no third-party API. Cached by the CDN for a day, keyed by the query only |
| `GET /api/account` | Session cookie | Whether the browser is signed in, and the account's passkeys and whether Google is linked; without the cookie nothing is read. Every page asks once, for the link in the header |
| `GET /api/favorites` | Session cookie | The account's favorites and hidden tours, as tour IDs |
| `PUT`, `DELETE /api/favorites/<id>`, `/api/hidden/<id>` | Session cookie, from the site's own pages | Mark a tour as a favorite or hide it, or remove the mark |
| `DELETE /api/account`, `DELETE /api/account/passkeys/<id>`, `DELETE /api/account/google`, `POST /api/auth/logout` | Session cookie, from the site's own pages | Delete the account or one of its sign-in methods, sign out |
| `POST /api/auth/passkey/{login,register}/{options,verify}` | From the site's own pages | Sign in with a passkey; create an account with one, or add one when signed in |
| `GET /api/auth/google?next=/path`, then Google calls `GET /api/auth/google/callback` | Public | Sign in with Google, or link it when signed in. Failures end at `/login?error=…` |
| `/api/mcp` | Public | The search and a tour's values for AI assistants, over MCP (see "MCP endpoint"); answered like `/api/tours` |
| `GET /api/health` | Public | Whether every background job wrote its data recently (see "Health check"); 503 when not, or when the database can't be read. Only the ages, no tour or visitor data. Cached by the CDN for 5 minutes when healthy |

### MCP endpoint

A public, stateless [MCP](https://modelcontextprotocol.io) server (Streamable HTTP) at `/api/mcp`, built with [mcp-handler](https://github.com/vercel/mcp-handler), without sign-in. [`/mcp`](https://gipfelfenster.vercel.app/mcp) explains to visitors how to connect an assistant.

| Tool | What it answers |
|---|---|
| `search_tours` | One activity on one day, with the home page's filters, defaults and pages of 20 (`searchDay`). It names the defaults it applied and links the same search on the site |
| `get_tour_details` | One tour on one day (`searchTourPage`): the journeys, the values at each waypoint that the activity rates, closures, military firing, wildlife zones, and up to 10 each of the variants, previous and next stages |
| `get_reference_data` | The activities with their grades (winter hikes have none), and the sources with their licenses |

- **Same values as the pages:** the tools (`src/server/mcp/tools.ts`) call the functions behind the pages, and `src/server/mcp/tours.ts` names the values in English. The steps of the filters are the sliders', so the link finds the same tours.
- **Sources:** values go in plain, and `src/server/mcp/credits.ts` collects their `Sourced<T>`: each answer lists every source once, with its license, its as-of time and which fields are stated, parsed or calculated. Each tour links its page here and at its source.
- **Language:** each tool takes `language`, for titles (`title_language` says which one a title is in), grade letters and the linked pages. Without it, titles, grades and tour pages are the German ones, the other links English. The names and reasons of values are always in English.
- **Left out:** the times and surface a source states (see "Times and lengths").
- **Without a bulletin:** `has_avalanche_bulletin` is false and a waypoint's danger null for the activities it is rated for, as their conditions then leave it out.
- **Reports:** links only, because of their license (CC BY-NC-ND).
- **Arguments:** where the site ignores a parameter it can't read, a tool answers with an error that says what is valid, so an assistant doesn't take the answer to another question for its own. A station can be given by name; the answer says which one was used and which others are similar.
- **No rate limit:** it costs what `/api/tours` costs and calls no third party. It stores and logs nothing.
- **Try it:** `npm run dev:sample`, then `npx @modelcontextprotocol/inspector` with `http://localhost:3000/api/mcp`; in Claude Code, `claude mcp add --transport http gipfelfenster https://gipfelfenster.vercel.app/api/mcp`.

## Accounts

Optional (`src/server/auth/`), without a name or an email address: an account is a random ID with passkeys, a link to Google, or both, favorites and hidden tours. The pages are `/login`, `/account`, `/favorites` and `/hidden`. Signed in, the header links the favorites and has a menu with hidden tours, account and signing out; not a hamburger menu for all, which would hide the favorites behind a tap.

- **In Redis, not Postgres:** its keys expire by themselves, and every PR's preview copies the production database.
- **One database with UtoTouren:** Upstash's free plan has only one, so both sites share its limits and its write token. This site's keys start with `gipfelfenster:` (left out below), UtoTouren's with `uto-touren:`. Until January 2027 neither had a prefix; `src/server/auth/old-keys.ts` moves an account when it is next used.

  | Key | Holds | Expires |
  |---|---|---|
  | `user:<id>`, `google:<hash>` | When it was created, the hash of a linked Google account; the account that belongs to | 2 years after the last use |
  | `user:<id>:passkeys`, `passkey:<credential>` | Per passkey the public key, a counter, its transports and when it was added; the account it belongs to | With the account |
  | `user:<id>:favorites`, `user:<id>:hidden` | Per favorite or hidden tour our ID of the tour, its source, its ID there, activity and title | With the account |
  | `user:<id>:sessions`, `session:<hash>` | The account's sessions, by the SHA-256 of the token in the cookie | 180 days after the last use |
  | `webauthn:challenge:<id>` | The challenge of a passkey being created or used, once | 5 minutes |

- **Passkeys** (`passkeys.ts`, [SimpleWebAuthn](https://simplewebauthn.dev)): the browser offers those it has for the site, so there is no name to type. They are bound to the host: another domain needs new ones, and a preview can't sign in. The last sign-in method can't be removed.
- **Google** (`google.ts`, [Arctic](https://arcticjs.dev)): OpenID Connect with PKCE and only the `openid` scope, so Google tells no more than its ID of the account, stored as an HMAC. A cookie keeps the flow for 10 minutes. An account has at most one Google account; one that belongs to another account is refused.
- **Requests that change something** have to come from the site's own pages (`Origin`), besides the session cookie being `HttpOnly` and `SameSite=Lax`.
- **Rate limits** (`src/server/rate-limit.ts`): per minute and client 10 for signing in and changes, 60 for changing favorites and hidden tours, 60 for reading with a session cookie and 120 for searching with one; the client is an HMAC of the IP address. Without Redis or when it fails, requests go through.
- **Favorites** (`src/server/favorites.ts`): at most 100 (`MAX_MARKS`), each one route. Their stars read one store in the browser (`useMarks.ts`); signed out, a star leads to `/login?favorite=<id>`, which saves it after signing in (with Google, the callback does).
  - **In the list** those that fit come first. The server orders it, as it is paged there: the home page and `/api/tours` read the favorites of a request with a session cookie. The MCP endpoint doesn't.
  - **When a tour's ID changes:** one listed under another since (`legs.same_as`) counts as that one (`listedAs` in `search.ts`). One that was withdrawn and comes back gets a new ID; the favorites page finds it by its record at the source and stores the new ID. One gone for good stays there by its title until removed.
  - **`/favorites`** has every favorite on every day with a forecast, from today on, whatever the filters say (`searchFavorites` in `search.ts`, `src/lib/tours/favorites.ts`): ratings, travel time or why there is none, closures and firing. Those with the next day rated good for both the weather and the conditions, and with a connection, come first. The station is the one remembered with the filters in the browser. On days without an avalanche bulletin it says that the danger isn't known yet. A favorite whose star is removed goes at once, with an "undo".
- **Hidden tours** (same file): at most 1,000, each one route, for tours done or not wanted; a tour is a favorite, hidden or neither. The button shows only when signed in.
  - **Left out** of the list, the map and the counts, on the server like a filter (`hidden` in `ResultOptions`). A search by name still has them, among those the filters leave out. The tour's page, variants and the MCP endpoint don't change.
  - **Shown again** by "undo", with the same button, or from the list of them below the results (this activity's) and on `/hidden` (all).
  - **Hiding a favorite** takes its star without asking first: the notice says so, and its "undo" gives the star back. Showing the tour again later doesn't.
  - One that was withdrawn and comes back under a new ID is no longer hidden.
- **When Redis fails,** a visitor counts as signed out, and the list says that it doesn't take favorites and hidden tours into account.

## Environment variables

Values live in Vercel and GitHub, never in the repo. Local development needs none (`npm run dev:sample`, see CONTRIBUTING.md).

| Variable | Where | Description |
|---|---|---|
| `DATABASE_URL` | Vercel, for production; GitHub: secret in the environment `Database` | Postgres connection. In Vercel the pooled address with the user `gipfelfenster_web`, which can only read (see [Database user](#database-user)); in GitHub the unpooled (direct) address with the owner, for migrations and pipelines. Previews get the address of their own branch from `ci.yml` |
| `MYSWITZERLAND_API_KEY` | GitHub: secret in the environment `Database` | Switzerland Tourism's API, for the styles of cross-country trails (see "Cross-country trails import"). Free key from [developer.myswitzerland.io](https://developer.myswitzerland.io) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Vercel, for production: set by the Upstash integration (store `upstash-kv`, shared with UtoTouren) | Redis, for the accounts and their rate limits. Without them nobody can sign in. Previews don't have them, so that code in a pull request can't reach the accounts |
| `KV_REST_API_READ_ONLY_TOKEN` | `.env.local`, by hand; optional | Used instead by `next dev` and, if set there, by previews, so that they never change production's accounts. Signing in doesn't work with it either |
| `AUTH_SECRET` | Vercel | For signing in with Google: key for the HMAC of Google account IDs. Generate it with `openssl rand -base64 32`. Changing it disconnects every linked Google account |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Vercel | For signing in with Google: OAuth client (type "Web application") from the Google Cloud Console, with the redirect URI `https://gipfelfenster.vercel.app/api/auth/google/callback` and only the `openid` scope |
| `VERCEL_TOKEN` (secret), `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (variables) | GitHub: the token in the environments `Production` and `Preview` | Deployments from GitHub Actions. `VERCEL_ORG_ID` is the team ID (`team_…`); with the user ID, Vercel answers "Project not found" |
| `NEON_API_KEY` (secret), `NEON_PROJECT_ID` (variable) | GitHub | Creating and deleting each PR's Neon branch. The key is limited to this Neon project, but can reach its production branch too. It is for the whole repository, so that a preview needs only one approval: the database holds only public data |
| `RELEASE_APP_PRIVATE_KEY` (secret), `RELEASE_APP_ID` (variable) | GitHub: the key in the environment `Release` | The GitHub App for release-please, so the release PR's checks run without approval |

`Production` and `Preview` wait for the owner's approval; `Database` and `Release` don't. All but `Preview` only accept the branch `main`, so a pipeline can't be started from another branch. Every other secret that deploys or reaches production is stored in one of them, never for the whole repository: a workflow changed on any branch could read it there.

The Upstash integration also adds `KV_REST_API_READ_ONLY_TOKEN`, `KV_URL` and `REDIS_URL` for production; the site doesn't use them there.

### Database user

The site signs in to Postgres as `gipfelfenster_web` (`drizzle/0046_web-user.sql`). It reads every table, also later ones, and changes nothing, so a flaw in the site can't either. Pipelines and migrations use the owner. Migrations make the user, but nobody can sign in with it until it has a password. Once, in Neon's project, with the production branch chosen:

1. **SQL Editor:** `ALTER ROLE gipfelfenster_web PASSWORD '<temporary password>'`, as Neon can only replace a password. Any will do, with at least 12 characters, upper and lower case, a digit and a symbol: nobody can sign in with it yet.
2. **Roles,** under "Postgres database" in the sidebar: reset its password. Neon makes a new one that is in no query history.
3. **SQL Editor:** `ALTER ROLE gipfelfenster_web LOGIN`.
4. **Vercel:** disconnect the Neon database from the project, without deleting it. Its variables go too: they have the owner's address. The running deployment keeps its values.
5. **Connect:** choose `gipfelfenster_web` and the pooled connection, store the address in Vercel as `DATABASE_URL`, for production only and sensitive, and deploy.

## Decisions for what comes next

Recorded now, so that the work in the roadmap doesn't need a refactor:

- **Conditions are computed ahead, like travel times and the weather:** a GitHub Action computes weather, avalanche and snow values a few times a day and stores them per day. The page reads them from memory and the data cache and never calls MeteoSwiss or SLF per search. A live call added later stays cache-first and rate-limited.
- **Own IDs, legs from several sources** (with the second route source): tours and legs keep stable IDs of their own, independent of any source, for links, the map and the MCP endpoint. In place since December 2026: `leg_links` records which source record a leg came from, and `legs.same_as` which leg is listed when several are the same tour (see "Data model").
- **Activity profiles** (`src/lib/activities.ts`): one profile per activity holds what differs between activities: travel bounds, weather window and limits, snow as a need, a hazard or only shown, wet ground, the cold spell, and whether avalanche danger applies. Code asks the profile instead of checking for an activity.
  - **Coverage:** every activity in `TOUR_ACTIVITIES` (`src/lib/tours/tour.ts`) has one, with its grade scale in `src/lib/grades.ts` (SAC ski, snowshoe, hiking and alpine scales, the K scale for via ferratas, the French rock scale, WI for ice, SchweizMobil's levels for cross-country trails and cycling tours; winter hikes have none).
  - **Offered:** the search offers those in `ACTIVITIES` (`src/lib/tour-search.ts`), the ones with imported tours.
- **License and attribution of published data** (in place for the MCP endpoint): every response states its sources and their licenses (Camptocamp CC BY-SA, OSM ODbL, swisstopo) and links each tour to its source. A database derived from OSM or Camptocamp that is published is shared alike. Camptocamp outings are never published, only linked.

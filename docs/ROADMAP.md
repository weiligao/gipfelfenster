# Roadmap

What Gipfelfenster does today, what is still open, and in which order. How things work is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** when something ships, it moves to "Done" as one line, and how it works goes into ARCHITECTURE.md. Each open item names the sources it adds, with their details below under "Sources for what comes next". Decisions stay while they hold and are updated when they change.

## Decisions

| Topic | Decision |
|---|---|
| Users | Public, with travel from Zürich HB first; user-chosen home stations later |
| Season | Winter first: ski and snowshoe tours. Then hiking, then via ferrata, high tours and climbing |
| Travel time | Computed every night for the next 14 days from each origin (Zürich HB for now). User-chosen home stations add more origins (see "Your own home station") |
| Start and end | Only Camptocamp routes with an access point and a stop within 2 km; a traverse also needs a second access point (its end). Travel time counts there and back |
| Duration | None: the app doesn't estimate how long a tour takes; the user judges whether the last journey home works |
| Ratings | Weather and conditions are rated good / fair / poor as hints with their reasons; the user filters on them. The app never says "safe" |
| Avalanches | Only for ski and snowshoe tours: the danger at the route's elevation and aspect joins the conditions rating |
| Conditions | Camptocamp outings are shown and linked only (CC BY-NC-ND) |
| Access | Production is public; public routes that call a third party are cache-first and rate-limited |
| Language | German UI, i18n ready for English |
| Multi-day tours, huts | Last: they need hut data, available only through SAC |

## Done

- **Ski and snowshoe tours that fit the day:** Camptocamp routes with a stop near the start and end, SAC grades, filters for grade, route type and ascent ([v1.0.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.0.0)).
- **Travel by public transport:** travel times from Zürich HB computed every night for 14 days; the shortest journey there (arriving by 12:00) and back (leaving between 14:00 and shortly after sunset); a date filter and a travel-time limit.
- **Weather and snow:** the MeteoSwiss forecast twice a day at every access point, summit and pass; the weather and conditions ratings with their filters, tooltips and the calculations page; the sources on the legal page.

## Open, in this order

### Avalanche danger on the route

- **Value:** for ski and snowshoe tours, the danger level at the route's elevation and aspect, as a second cause of the conditions rating. Each waypoint links its warning region's bulletin, and the row's details show the avalanche problems with SLF's own description.
- **Sources:** SLF bulletin (CAAML v6) and its warning regions.
- **Decisions:**
  - **Levels:** 1–2 good, 3 fair, 4–5 poor. They count where the route lies in the bulletin's core zone (the elevation and aspects its problems name); elsewhere the page says "lower than" the level and rates one level lower, never a guessed level.
  - **Spring days:** when the bulletin gives a morning and an afternoon level (`earlier`, `later`), the worse one counts.
  - **Text:** SLF's description of each problem is shown (CC BY 4.0), collapsed under the table.
- **Bulletin, measured December 15, 2026:**
  - **Endpoint:** `https://aws.slf.ch/api/bulletin/caaml/<lang>/geojson`, which carries each region's polygon (149 regions, 130 KB); `?activeAt=<time>` returns the bulletin valid then, for fixtures. A region's bulletin as a PDF: `https://aws.slf.ch/api/bulletin/document/regional/<lang>/<id>`, with the region ID without `CH-`.
  - **Timing:** issued at 17:00 for the next day, updated at 08:00. So there is a value for today and, from 17:00, for tomorrow, never for the other days of the 14. Regions without a bulletin (16 of 149 that day) have none.
  - **Size:** 2.3 MB per answer, almost all text; the levels, problems and texts the page needs fit in about 300 KB per day for German and English.
- **Where it runs:** a GitHub Action at 07:15 and 16:15 UTC stores the bulletin per day under a new version, with every waypoint's region, like the weather; the page never calls SLF.
- **Acceptance:** fixtures for a region without a bulletin, a spring day with `earlier` and `later`, and a problem without elevation or aspects; 5 routes compared with the White Risk map; not shown for other activities.

### Slopes along the route

- **Value:** where the route has a line, its steepest slopes with their elevation and aspect, and SLF's graphical reduction method shown as information, never a verdict; without a line, "slope unknown". The slopes' own elevations and aspects then decide whether the route lies in the bulletin's core zone, instead of Camptocamp's aspects.
- **Sources:** Camptocamp route lines (`geom_detail`, CC BY-SA, already kept in `source_records`); swisstopo swissALTI3D.
- **Route lines, measured December 15, 2026:** in Camptocamp's Swiss list (`has_geom_detail`), 914 of 4,736 one-day ski routes (19 %) and 116 of 538 snowshoe routes (22 %) have a line, routes of quality "great" far more often (78 %) than "medium" (14 %). The share among imported tours is still to be counted in `source_records`.
- **Elevation model:** swissALTI3D's 2 m cloud-optimized GeoTIFFs, 1 km tiles of about 1 MB, found through the STAC API (`https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=…`; the newest year per tile counts). A sample of 25 lines: median 9 km and 8 tiles. About 10,000 tiles (5–10 GB) for all lines, streamed once on a runner and not kept; then only lines that changed in the weekly import.
- **Stored:** per leg, the steepest slope and the stretches over 30°, 35° and 40° with their elevation and aspect: under 1 KB per tour, about 1 MB in all, written by a workflow of its own after the Camptocamp import.

### Measured snow and recent reports

- **Value:** what was measured now and in the last days: snow depth and new snow from the nearest station at a similar elevation, and the latest Camptocamp outings (date, condition rating, link). When the model's snow depth and the measurement disagree, the lower one counts.
- **Sources:** SLF IMIS and observer stations (registration for live data first); MeteoSwiss open station data; Camptocamp outings (show and link only, CC BY-NC-ND), fetched daily; optionally Copernicus Sentinel-2 snow cover.
- **Acceptance:** anonymized fixtures (no author names); links work; "no report in the last 14 days" shown correctly.

### Your own home station

- **Value:** each user enters their station; travel times are computed from it.
- **Sources:** GTFS (more origins, then hubs); OJP for home ↔ hub; SIRI-SX disruptions on opentransportdata.swiss.
- **Approach,** measured on the first runs (about 6 minutes of GitHub Actions and 7 MB per origin for 14 days, twice that while the previous night is kept, so Neon's free 1 GB holds roughly 50–70 origins and one job about 60), in order:
  1. **Each station once:** users share stations, so origins grow much more slowly than users.
  2. **Parallel jobs:** a GitHub Actions matrix (free for public repos), each job computing a share of the origins and saving its rows under the same new version as it finishes; a final job switches to it, and the next run deletes rows of a version that never went live.
  3. **Hubs,** past roughly 50–70 origins: about 50 hub stations precomputed, the user's trip to the 2–3 nearest hubs checked live with OJP (see ARCHITECTURE.md, "Scaling to many origins"). Storage and nightly compute then stay fixed.
  - **Ruled out:** computing a station on demand. A scan takes about 25 seconds per day, too slow for a page and far beyond Vercel Hobby's 4 CPU-hours a month.
  - **Also needed:** the station stays in the URL and the browser, never on the server (privacy check); stricter rate limits; license check.

### Hiking, with merged sources

- **Value:** summer hiking tours, with their own weather limits (thunderstorms, snow line, heat), from more than one source without duplicates.
- **Sources:** Camptocamp hiking routes; swissTLM3D hiking network (swisstopo, open); OSM (ODbL: attribution; share-alike only for a published derived database).
- **Code and schema:** each source in its own `sources/<source>/` folder and `import-<source>` workflow; stable own IDs, `leg_links` and activity profiles (see ARCHITECTURE.md, "Decisions for what comes next").
- **Merging at leg level:** summits and huts first, then routes. A candidate is the same leg when its line overlaps the other's within a 50 m buffer by at least about 70 % and the end points lie within 200 m. Merged legs keep every source; otherwise they stay separate. IDs stay stable, manual decisions persist, and when sources disagree both values are shown. The thresholds are tuned on a hand-checked sample.
- **Search at this size:** measure the cached size per activity after merging. Below about 10,000 tours per activity (about 1.5 MB compact), filtering in memory stays. Above that, the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.

### On the map

- **Value:** results on a swisstopo map, colored by rating, with a slope > 30° layer; list and map stay in sync. The map always has the list as its accessible equivalent.
- **Sources:** swisstopo tiles (WMTS) and the slope layer, with MapLibre GL JS.
- **`/api/search`:** the map (and later the MCP endpoint) reads the results from a public route with CDN caching (`s-maxage` until the next nightly run, `stale-while-revalidate`), keyed by the full query.
- **Acceptance:** Playwright on desktop and phone with axe; list and map show the same tours; no horizontal scrolling.

### Later, in this order

1. **More tour types:** via ferrata, high tours, alpine and rock climbing, with their grades and weather (dry rock, thunderstorms). Sources: Camptocamp; OSM `via_ferrata`.
2. **Car travel:** travel by car as an alternative to public transport. Sources: the OSM road network (self-hosted routing or openrouteservice), parking from OSM.
3. **MCP endpoint:** the search for AI assistants, with sources and licenses in every response. No new source.
4. **Proprietary data or an SAC partnership, last:** SAC Tourenportal data and the SAC ski-route layer; hut availability and reservations, with which multi-day hut tours come.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

## Sources for what comes next

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are described in ARCHITECTURE.md, "Data sources".

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Live connections | opentransportdata.swiss OJP 2.0 | API key, rate-limited | Credit | Home station |
| Avalanche bulletin, warning regions | SLF CAAML API | Open, no key | CC BY 4.0, credit SLF | Avalanche danger |
| Elevation, slope, aspect | swisstopo swissALTI3D | Free open government data | Credit swisstopo | Slopes |
| Route lines | Camptocamp `geom_detail` (where it exists) | Free, no key | CC BY-SA 3.0 | Slopes, map |
| Measured snow | SLF IMIS and manual stations (measurement API), MeteoSwiss SwissMetNet | SLF live data: registration | Credit SLF / MeteoSwiss | Measured snow |
| Recent reports | Camptocamp outings | Free | CC BY-NC-ND 3.0: show and link only | Recent reports |
| Snow cover (optional) | Copernicus Sentinel-2 | Free | Credit Copernicus | Measured snow |
| Disruptions | opentransportdata.swiss SIRI-SX | API key | Credit opentransportdata.swiss | Home station |
| Hiking routes | Camptocamp; swisstopo swissTLM3D hiking network; OSM | Free | CC BY-SA 3.0; credit swisstopo; ODbL | Hiking |
| Base map, overlays | swisstopo (geo.admin.ch) WMTS, slope > 30° | Free open government data | Credit swisstopo | Map |
| Roads, parking | OSM (self-hosted routing or openrouteservice) | Free | ODbL | Car travel |

### SLF (snow and avalanches)

| Data | Endpoint | Notes |
|---|---|---|
| Avalanche bulletin: danger level per warning region, elevation limit, aspects, avalanche problems, snowpack and weather text | `https://aws.slf.ch/api/bulletin/caaml/<lang>/json` (`/geojson` with the region polygons, `?activeAt=` for past bulletins) | Issued at 17:00, updated at 08:00; see "Avalanche danger on the route" |
| IMIS stations (about 190, mostly 2,000–3,000 m): snow depth, simulated new snow (SNOWPACK), air and surface temperature, wind; every 30 minutes, unchecked | `https://measurement-api.slf.ch` | Live data needs registration (SLF data service); older than 7 days as file download or on EnviDat |
| Manual observer stations: measured new snow and snow depth, daily around 07:00 | Same | |
| Snow maps (new snow, snow depth, relative snow depth, snow profiles) | slf.ch | Viewer only: link, don't embed |

### Map (swisstopo)

Base maps and layers from geo.admin.ch as free open government data, with the credit "© swisstopo". Overlays: slopes over 30°, hiking trail network. swissALTI3D (the 2 m elevation model) gives the elevation of weather points and the slope and aspect along a route line. Links: map.geo.admin.ch with `center` and `z`. The map needs its credit on the map itself.

### OpenStreetMap

ODbL: credit "© OpenStreetMap contributors". Share-alike applies to a published derived database, not to a page that shows results. For hiking routes (merged with Camptocamp and swissTLM3D at leg level), via ferratas (`via_ferrata`), and roads and parking for car travel.

### Not yet checked

- SchweizMobil routes (check the license).
- hikr, Gipfelbuch: only with permission.
- SAC ski and snowshoe route layer, hut availability (hut-reservation.org) and the SAC Tourenportal: no public API; only through SAC, last.

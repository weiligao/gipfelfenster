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
| Ratings | Weather and conditions are rated Gut / Mittel / Schlecht as hints with their reasons; the user filters on them. The app never says "safe" |
| Avalanches | Only for ski and snowshoe tours: the danger at the route's elevation and aspect joins the Verhältnisse rating |
| Conditions | Camptocamp outings are shown and linked only (CC BY-NC-ND) |
| Access | Production is public; public routes that call a third party are cache-first and rate-limited |
| Language | German UI, i18n ready for English |
| Multi-day tours, huts | Last: they need hut data, available only through SAC |

## Done

- **Ski and snowshoe tours that fit the day:** Camptocamp routes with a stop near the start and end, SAC grades, filters for grade, route type and ascent ([v1.0.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.0.0)).
- **Travel by public transport:** travel times from Zürich HB computed every night for 14 days; the shortest journey there (arriving by 12:00) and back (leaving between 14:00 and shortly after sunset); a date filter and a travel-time limit.
- **Weather and snow:** the MeteoSwiss forecast twice a day at every access point, summit and pass; the ratings Wetter and Verhältnisse with their filters, tooltips and the page "So rechnet Gipfelfenster"; the sources in the Impressum.

## Open, in this order

### Tune the ratings

- Compare 3 tours with the MeteoSwiss local forecast and tune the thresholds in `src/lib/activities.ts`.
- **Later causes**, each added to Wetter or Verhältnisse only when it helps narrow the choice: summit wind from pressure levels (the model grid smooths summits: 700 hPa ≈ 3,000 m, 600 hPa ≈ 4,200 m), freezing level, summit visibility, overnight refreeze for spring ski tours, fresh snow as an optional limit, "skis on from" (the lowest point with enough snow, and how far skis are carried), weather points every 500 m of elevation with swissALTI3D elevations.
- **Forecasts after day 5:** ECMWF, marked uncertain.

### Check the connection live

- Live check of the top 10 with OJP (opentransportdata.swiss, API key), behind a cached, rate-limited `/api/connection`.
- **Acceptance:** 10 random (stop, date) pairs against the SBB app within ±5 min; the nightly run without failures for a week.

### Avalanche danger on the route, with slopes

- **Value:** for ski and snowshoe tours, the danger level at the route's elevation and aspect and the avalanche problems, with the bulletin link, as a cause of the Verhältnisse rating. Where the route has a line, the steepest slopes and their aspects along it, and SLF's graphical reduction method shown as information, never a verdict; without a line, "Steilheit unbekannt".
- **Sources:** SLF bulletin (CAAML) and warning regions; Camptocamp route lines (`geom_detail`, CC BY-SA) where they exist; swissALTI3D for slope and aspect.
- **First task:** measure how many imported routes have a line (from `source_records`); the saved fixtures have none.
- **Acceptance:** fixtures for several bulletin cases; 5 routes compared with the White Risk map; not shown for other activities.

### Measured snow and recent reports

- **Value:** what was measured now and in the last days: snow depth and new snow from the nearest station at a similar elevation, and the latest Camptocamp outings (date, condition rating, link). When the model's snow depth and the measurement disagree, the lower one counts.
- **Sources:** SLF IMIS and observer stations (registration for live data first); MeteoSwiss open station data; Camptocamp outings (show and link only, CC BY-NC-ND), fetched daily; optionally Copernicus Sentinel-2 snow cover.
- **Acceptance:** anonymised fixtures (no author names); links work; "no report in the last 14 days" shown correctly.

### Your own home station

- **Value:** each user enters their station; travel times are computed from it.
- **Sources:** GTFS (more origins, then hubs); OJP for home ↔ hub; SIRI-SX disruptions on opentransportdata.swiss.
- **Approach,** measured on the first runs (about 6 minutes of GitHub Actions and 7 MB per origin for 14 days, twice that while the previous night is kept, so Neon's free 1 GB holds roughly 50–70 origins and one job about 60), in order:
  1. **Each station once:** users share stations, so origins grow much more slowly than users.
  2. **Parallel jobs:** a GitHub Actions matrix (free for public repos), each job computing a share of the origins and saving its rows under the same new version as it finishes; a final job switches to it, and the next run deletes rows of a version that never went live.
  3. **Hubs,** past roughly 50–70 origins: about 50 hub stations precomputed, the user's trip to the 2–3 nearest hubs checked live with OJP (see ARCHITECTURE.md, "Scaling to many origins"). Storage and nightly compute then stay fixed.
  - **Ruled out:** computing a station on demand. A scan takes about 25 seconds per day, too slow for a page and far beyond Vercel Hobby's 4 CPU-hours a month.
  - **Also needed:** the station stays in the URL and the browser, never on the server (privacy check); stricter rate limits; licence check.

### Hiking, with merged sources

- **Value:** summer hiking tours, with their own weather limits (thunderstorms, snow line, heat), from more than one source without duplicates.
- **Sources:** Camptocamp hiking routes; swissTLM3D hiking network (swisstopo, open); OSM (ODbL: attribution; share-alike only for a published derived database).
- **Code and schema:** each source in its own `sources/<source>/` folder and `import-<source>` workflow; stable own IDs, `leg_links` and activity profiles (see ARCHITECTURE.md, "Decisions for what comes next").
- **Merging at leg level:** summits and huts first, then routes. A candidate is the same leg when its line overlaps the other's within a 50 m buffer by at least about 70 % and the end points lie within 200 m. Merged legs keep every source; otherwise they stay separate. IDs stay stable, manual decisions persist, and when sources disagree both values are shown. The thresholds are tuned on a hand-checked sample.
- **Search at this size:** measure the cached size per activity after merging. Below about 10,000 tours per activity (about 1.5 MB compact), filtering in memory stays. Above that, the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.

### On the map

- **Value:** results on a swisstopo map, coloured by rating, with a slope > 30° layer; list and map stay in sync. The map always has the list as its accessible equivalent.
- **Sources:** swisstopo tiles (WMTS) and the slope layer, with MapLibre GL JS.
- **`/api/search`:** the map (and later the MCP endpoint) reads the results from a public route with CDN caching (`s-maxage` until the next nightly run, `stale-while-revalidate`), keyed by the full query.
- **Acceptance:** Playwright on desktop and phone with axe; list and map show the same tours; no horizontal scrolling.

### Later, in this order

1. **More tour types:** via ferrata, high tours, alpine and rock climbing, with their grades and weather (dry rock, thunderstorms). Sources: Camptocamp; OSM `via_ferrata`.
2. **Car travel:** travel by car as an alternative to public transport. Sources: the OSM road network (self-hosted routing or openrouteservice), parking from OSM.
3. **MCP endpoint:** the search for AI assistants, with sources and licences in every response. No new source.
4. **Wildlife rest zones:** routes crossing one are marked, and the zones appear as a map layer. Source: BAFU Wildruhezonen und Wildschutzgebiete (open, geo.admin).
5. **Proprietary data or an SAC partnership, last:** SAC Tourenportal data and the SAC ski-route layer; hut availability and reservations, with which multi-day hut tours come.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

## Sources for what comes next

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are described in ARCHITECTURE.md, "Data sources".

| Data | Source | Access | Licence / credit | For |
|---|---|---|---|---|
| Live connections | opentransportdata.swiss OJP 2.0 | API key, rate-limited | Credit | Live check, home station |
| Avalanche bulletin | SLF CAAML API | Open | Credit SLF | Avalanche danger |
| Elevation, slope, aspect | swisstopo swissALTI3D | Free open government data | Credit swisstopo | Ratings, avalanche danger |
| Route lines | Camptocamp `geom_detail` (where it exists) | Free, no key | CC BY-SA 3.0 | Avalanche danger, map |
| Measured snow | SLF IMIS and manual stations (measurement API), MeteoSwiss SwissMetNet | SLF live data: registration | Credit SLF / MeteoSwiss | Measured snow |
| Recent reports | Camptocamp outings | Free | CC BY-NC-ND 3.0: show and link only | Recent reports |
| Snow cover (optional) | Copernicus Sentinel-2 | Free | Credit Copernicus | Measured snow |
| Disruptions | opentransportdata.swiss SIRI-SX | API key | Credit opentransportdata.swiss | Home station |
| Hiking routes | Camptocamp; swisstopo swissTLM3D hiking network; OSM | Free | CC BY-SA 3.0; credit swisstopo; ODbL | Hiking |
| Base map, overlays | swisstopo (geo.admin.ch) WMTS, slope > 30° | Free open government data | Credit swisstopo | Map |
| Roads, parking | OSM (self-hosted routing or openrouteservice) | Free | ODbL | Car travel |
| Wildlife rest zones | BAFU Wildruhezonen und Wildschutzgebiete (geo.admin) | Free open government data | Credit BAFU | Wildlife rest zones |

### SLF (snow and avalanches)

| Data | Endpoint | Notes |
|---|---|---|
| Avalanche bulletin: danger level per warning region, elevation limit, aspects, avalanche problems, snowpack and weather text | `https://aws.slf.ch/api/bulletin/caaml` (products under `/api/bulletin/document/`) | Winter: evening issue and morning update; check the publication times |
| IMIS stations (about 190, mostly 2,000–3,000 m): snow depth, simulated new snow (SNOWPACK), air and surface temperature, wind; every 30 minutes, unchecked | `https://measurement-api.slf.ch` | Live data needs registration (SLF data service); older than 7 days as file download or on EnviDat |
| Manual observer stations: measured new snow and snow depth, daily around 07:00 | Same | |
| Snow maps (new snow, snow depth, relative snow depth, snow profiles) | slf.ch | Viewer only: link, don't embed |

### Map (swisstopo)

Base maps and layers from geo.admin.ch as free open government data, with the credit "© swisstopo". Overlays: slopes over 30°, wildlife rest areas (BAFU), hiking trail network. swissALTI3D (the 2 m elevation model) gives the elevation of weather points and the slope and aspect along a route line. Links: map.geo.admin.ch with `center` and `z`. The map needs its credit on the map itself.

### OpenStreetMap

ODbL: credit "© OpenStreetMap contributors". Share-alike applies to a published derived database, not to a page that shows results. For hiking routes (merged with Camptocamp and swissTLM3D at leg level), via ferratas (`via_ferrata`), and roads and parking for car travel.

### Not yet checked

- SchweizMobil routes (check the licence).
- hikr, Gipfelbuch: only with permission.
- SAC ski and snowshoe route layer, hut availability (hut-reservation.org) and the SAC Tourenportal: no public API; only through SAC, last.

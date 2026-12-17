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
| Conditions | Measured snow and Camptocamp outings are shown, never rated; outings are shown and linked only (CC BY-NC-ND) |
| Access | Production is public; public routes that call a third party are cache-first and rate-limited |
| Language | German UI, i18n ready for English |
| Multi-day tours, huts | Last: they need hut data, available only through SAC |

## Done

- **Ski and snowshoe tours that fit the day:** Camptocamp routes with a stop near the start and end, SAC grades, filters for grade, route type and ascent ([v1.0.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.0.0)).
- **Travel by public transport:** travel times from Zürich HB computed every night for 14 days; the shortest journey there (arriving by 12:00) and back (leaving between 14:00 and shortly after sunset); a date filter and a travel-time limit.
- **Weather and snow:** the MeteoSwiss forecast twice a day at every access point, summit and pass; the weather and conditions ratings with their filters, tooltips and the calculations page; the sources on the legal page.
- **Avalanche danger:** SLF's bulletin twice a day for today and tomorrow; the danger at each waypoint's elevation and the tour's aspects joins the conditions rating; each waypoint links its region's bulletin.
- **Measured snow:** twice a day the latest snow depth of SLF's and MeteoSwiss's stations; each waypoint shows that of the nearest station within 15 km and 300 m of elevation next to the forecast, linked to the station.
- **Recent reports:** twice a day the Swiss ski and snowshoe outings on Camptocamp; each tour shows up to three of the last 14 days (date, the reporter's rating, snow line), each linked, or says there is none; a filter shows only tours with one.

## Open, in this order

### Slopes along the route

- **Value:** where the route has a line, its steepest slopes with their elevation and aspect, and SLF's graphical reduction method shown as information, never a verdict; without a line, "slope unknown". The slopes' own elevations and aspects then decide whether the route lies in the bulletin's core zone, instead of Camptocamp's aspects: they become the terrain pieces that `src/lib/avalanche/danger.ts` matches (see ARCHITECTURE.md, "Avalanche danger").
- **Sources:** Camptocamp route lines (`geom_detail`, CC BY-SA, already kept in `source_records`); swisstopo swissALTI3D.
- **Route lines, measured December 15, 2026:** in Camptocamp's Swiss list (`has_geom_detail`), 914 of 4,736 one-day ski routes (19 %) and 116 of 538 snowshoe routes (22 %) have a line, routes of quality "great" far more often (78 %) than "medium" (14 %). Among the imported tours (December 16, 2026), 688 of 3,827 ski tours (18.0 %) and 102 of 501 snowshoe tours (20.4 %) have one, so about 4 in 5 tours would show "slope unknown".
- **Elevation model:** swissALTI3D's 2 m cloud-optimized GeoTIFFs, 1 km tiles of about 1 MB, found through the STAC API (`https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=…`; the newest year per tile counts). A sample of 25 lines: median 9 km and 8 tiles. About 10,000 tiles (5–10 GB) for all lines, streamed once on a runner and not kept; then only lines that changed in the weekly import.
- **Stored:** per leg, the steepest slope and the stretches over 30°, 35° and 40° with their elevation and aspect: under 1 KB per tour, about 1 MB in all, written by a workflow of its own after the Camptocamp import.

### Your own home station

- **Value:** each user enters their station; travel times are computed from it.
- **Sources:** GTFS (more origins, then hubs with the legs between them and the stations nearby); SIRI-SX disruptions on opentransportdata.swiss.
- **Measured** (December 2026, Zürich HB as the only origin):
  - **Compute:** the nightly job takes about 2 minutes; setup and loading the feed take about 1.5 of them, the 14 days 34 seconds. Each further origin adds about 15 seconds.
  - **Storage:** about 1.5 MB per origin and version (940 KB of rows plus Postgres overhead). The whole database is 55 MB; Neon counts 82 MB of storage with its branches, and 3 MB of history.
  - **Reuse:** a second run on an unchanged timetable computed none of the 14 days and stored nothing new.
- **Approach,** in order (costs per origin in ARCHITECTURE.md, "Scaling to many origins"; Neon's free 1 GB holds roughly 200 to 400 origins):
  1. **Each station once:** users share stations, so origins grow much more slowly than users.
  2. **Parallel jobs,** only if one job gets too long: 400 origins take under two hours in one job (GitHub's limit is 6), less on nights that reuse most days. Then a GitHub Actions matrix, each job saving its share of the origins under the same new version; a final job switches to it, and the next run deletes rows of a version that never went live.
  3. **Hubs:** the nightly run computes 60 hubs (`src/lib/travel/hubs.ts`) and the legs between every Swiss stop and its 3 fastest hubs, so a home station's trip is joined from stored pieces without a live call (ARCHITECTURE.md, "Scaling to many origins"). The search joins the day of a stop that isn't a hub from these pieces (`src/lib/travel/join.ts`). The station is in the URL (`from`) and chosen in the filters, which suggest stops as you type; a journey joined at a hub names the hub next to the link to SBB's timetable.
- **Ruled out:** computing a station on demand. Loading the timetable alone takes about 35 seconds on a GitHub runner, too slow for a page and far beyond Vercel Hobby's 4 CPU-hours a month.
- **Also needed:** the station stays in the URL and the browser, never on the server (privacy check); license check for SIRI-SX.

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

1. **More snow data, optional:** where no station is near, snow cover from Copernicus Sentinel-2; and the new snow the stations measure (SLF's observers, MeteoSwiss `hns000d0`) next to the forecast new snow, shown like the snow depth. On December 16, 2026, 2,255 of 3,345 waypoints (67 %) had a station within reach; in a sample of 477 Swiss ski routes, 95 % of starts and 53 % of tops. Summits are what's missing.
2. **More tour types:** via ferrata, high tours, alpine and rock climbing, with their grades and weather (dry rock, thunderstorms). Sources: Camptocamp; OSM `via_ferrata`.
3. **Car travel:** travel by car as an alternative to public transport. Sources: the OSM road network (self-hosted routing or openrouteservice), parking from OSM.
4. **MCP endpoint:** the search for AI assistants, with sources and licenses in every response. No new source.
5. **English UI:** the pages in English, chosen by the visitor. The UI text is ready (`src/lib/i18n/en.ts` has the shape of `de.ts`); still German only are the content pages (privacy, legal, calculations), the region names in the bulletin links, and the bulletin PDF itself, as the avalanche run fetches only `/caaml/de/geojson`. SLF publishes the same bulletin in English: fetch `/caaml/en/geojson` too for the region names, and link the English PDF. No new source. French and Italian later, the same way: SLF's PDFs and MeteoSwiss's pages exist in both, so the links follow the UI language; what they need is their own dictionaries next to `de.ts` and `en.ts`, and SLF's region names in that language.
6. **Proprietary data or an SAC partnership, last:** SAC Tourenportal data and the SAC ski-route layer; hut availability and reservations, with which multi-day hut tours come.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

## Sources for what comes next

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are described in ARCHITECTURE.md, "Sources".

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Elevation, slope, aspect | swisstopo swissALTI3D | Free open government data | Credit swisstopo | Slopes |
| Route lines | Camptocamp `geom_detail` (where it exists) | Free, no key | CC BY-SA 3.0 | Slopes, map |
| Measured new snow | SLF manual stations (measurement API), MeteoSwiss manual stations (`hns000d0`) | Free, no key | CC BY 4.0, credit SLF / MeteoSwiss | More snow data |
| Snow cover (optional) | Copernicus Sentinel-2 | Free | Credit Copernicus | More snow data |
| Disruptions | opentransportdata.swiss SIRI-SX | API key | Credit opentransportdata.swiss | Home station |
| Hiking routes | Camptocamp; swisstopo swissTLM3D hiking network; OSM | Free | CC BY-SA 3.0; credit swisstopo; ODbL | Hiking |
| Base map, overlays | swisstopo (geo.admin.ch) WMTS, slope > 30° | Free open government data | Credit swisstopo | Map |
| Roads, parking | OSM (self-hosted routing or openrouteservice) | Free | ODbL | Car travel |

### SLF (snow and avalanches)

| Data | Endpoint | Notes |
|---|---|---|
| Snow maps (new snow, snow depth, relative snow depth, snow profiles) | slf.ch | Viewer only: link, don't embed |

### Map (swisstopo)

Base maps and layers from geo.admin.ch as free open government data, with the credit "© swisstopo". Overlays: slopes over 30°, hiking trail network. swissALTI3D (the 2 m elevation model) gives the elevation of weather points and the slope and aspect along a route line. Links: map.geo.admin.ch with `center` and `z`. The map needs its credit on the map itself.

### OpenStreetMap

ODbL: credit "© OpenStreetMap contributors". Share-alike applies to a published derived database, not to a page that shows results. For hiking routes (merged with Camptocamp and swissTLM3D at leg level), via ferratas (`via_ferrata`), and roads and parking for car travel.

### Not yet checked

- SchweizMobil routes (check the license).
- hikr, Gipfelbuch: only with permission.
- SAC ski and snowshoe route layer, hut availability (hut-reservation.org) and the SAC Tourenportal: no public API; only through SAC, last.

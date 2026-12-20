# Roadmap

What Gipfelfenster does today, what is still open, and in which order. How things work is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** when something ships, it moves to "Done" as one line, and how it works goes into ARCHITECTURE.md. Each open item names the sources it adds, with their details below under "Sources for what comes next". Decisions stay while they hold and are updated when they change.

## Decisions

| Topic | Decision |
|---|---|
| Users | Public; travel starts from Zürich HB or a station the user picks |
| Season | Every Camptocamp tour type all year: ski and snowshoe tours, hiking, via ferrata, high tours, rock and ice climbing; other sources merged later |
| Travel time | Computed every night for the next 14 days from 60 hubs; a station that isn't a hub is joined through its 3 fastest hubs (ARCHITECTURE.md, "Scaling to many origins") |
| Start and end | Only Camptocamp routes with an access point and a stop within 2 km; a traverse also needs a second access point (its end). Travel time counts there and back |
| Duration | None: the app doesn't estimate how long a tour takes; the user judges whether the last journey home works |
| Ratings | Weather and conditions are rated good / fair / poor as hints with their reasons; the user filters on them. The app never says "safe" |
| Avalanches | For ski and snowshoe tours, high tours and ice climbing: the level of the regions the tour lies in joins the conditions rating, never lowered |
| Conditions | Measured snow and Camptocamp outings are shown, never rated; outings are shown and linked only (CC BY-NC-ND) |
| Access | Production is public; public routes that call a third party are cache-first and rate-limited |
| Language | German UI, i18n ready for English |
| Multi-day tours, huts | Last: they need hut data, available only through SAC |

## Done

- **Ski and snowshoe tours that fit the day:** Camptocamp routes with a stop near the start and end, SAC grades, filters for grade, route type and ascent ([v1.0.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.0.0)).
- **Travel by public transport:** travel times from Zürich HB computed every night for 14 days; the shortest journey there (arriving by 12:00) and back (leaving between 14:00 and shortly after sunset); a date filter and a travel-time limit.
- **Weather and snow:** the MeteoSwiss forecast at every access point, summit and pass (four times a day); the weather and conditions ratings with their filters, tooltips and the calculations page; the sources on the legal page.
- **Avalanche danger:** SLF's bulletin twice a day for today and tomorrow; the level of each waypoint's region joins the conditions rating, never lowered; each waypoint links its region's bulletin.
- **Measured snow:** twice a day the latest snow depth of SLF's and MeteoSwiss's stations; each waypoint shows that of the nearest station within 15 km and 300 m of elevation next to the forecast, linked to the station.
- **Recent reports:** twice a day the Swiss outings on Camptocamp; each tour shows up to three of the last 14 days (date, the reporter's rating, snow line), each linked, or says there is none; a filter shows only tours with one.
- **Your own home station:** travel from any Swiss stop, picked in the filters with suggestions as you type and kept in the URL; 60 hubs computed every night, other stops joined through their 3 fastest hubs, the hub named on the journey ([v1.10.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.10.0)).
- **Summer and climbing tours:** every Camptocamp tour type (hiking, via ferrata, high tours, rock and ice climbing, mountain biking), each with its own grade scale, weather limits and hours, and conditions (snow as a need or a hazard, wet rock, avalanche danger where it applies); crags and waterfalls as weather points; the weather from MeteoSwiss's own model files instead of Open-Meteo, without a limit on places.

## Open, in this order

### Ratings for summer tours

- **Value:** what the first release of the summer and climbing tours leaves out: heat; the overnight refreeze on high tours (the summit's temperature below 0 °C between 00 and 06); a cold spell for ice climbing (the last 3 days below freezing); thunderstorm risk (`CAPE_ML`), and calibrating the lightning potential index on summer days. The limits of the new types are a first set, to be tuned with the first summer's ratings. Also: the lightning potential as the highest over a few kilometers around the point, or from the ensemble (a deterministic run often places a thunderstorm cell a few kilometers off); stricter wet-ground limits for higher grades (T4+, PD+); relative humidity for greasy rock.
- **Sources:** MeteoSwiss's model files, already read; they have `T_2M`, `HZEROCL` (freezing level) and `CAPE_ML`, each about 70 MB a run.

### Hiking and mountain biking with merged sources

- **Value:** more hikes and mountain bike tours than Camptocamp has (82 Swiss mountain bike routes, about 35 usable), from Switzerland's signposted routes, merged with Camptocamp's tours without duplicates.
- **Sources:** ASTRA's "Wanderland Schweiz" (the signposted national, regional and local hiking routes, with a layer of closures; open with attribution, `ch.astra.wanderland`); ASTRA's "Mountainbikeland Schweiz" (`ch.astra.mountainbikeland`, a GeoPackage of 100 MB, February 2026: 307 routes, 290 of them local, the national and regional ones in 503 stages; per route and stage technique and fitness as easy / medium / difficult, length, ascent and descent; path segments flagged as singletrail or not and paved or unpaved; open with attribution); swissTLM3D hiking trails (path class Wanderweg, Bergwanderweg, Alpinwanderweg; a map layer and a check of the grade, not tours); OSM (`sac_scale`, `via_ferrata` with `via_ferrata_scale`).
- **Code and schema:** each source in its own `sources/<source>/` folder and `import-<source>` workflow; stable own IDs, `leg_links` and activity profiles (see ARCHITECTURE.md, "Decisions for what comes next").
- **Merging at leg level:** summits and huts first, then routes. A candidate is the same leg when its line overlaps the other's within a 50 m buffer by at least about 70 % and the end points lie within 200 m. Merged legs keep every source; otherwise they stay separate. IDs stay stable, manual decisions persist, and when sources disagree both values are shown. The thresholds are tuned on a hand-checked sample.
- **Search at this size:** measure the cached size per activity after merging. Below about 10,000 tours per activity (about 1.5 MB compact), filtering in memory stays. Above that, the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.

### Slopes along the route

- **Value:** where the route has a line, its steepest slopes with their elevation and aspect, and SLF's graphical reduction method shown as information, never a verdict; without a line, "slope unknown". With the slopes' own elevations and aspects the page can show which of the bulletin's core zones the steep stretches cross, as information too: the rating keeps the region's level (see ARCHITECTURE.md, "Avalanche danger"). Without a line nothing is inferred between the waypoints; the calculations page points to White Risk and Skitourenguru for judging the slopes.
- **Sources:** Camptocamp route lines (`geom_detail`, CC BY-SA, already kept in `source_records`); swisstopo swissALTI3D.
- **Route lines, measured December 15, 2026:** in Camptocamp's Swiss list (`has_geom_detail`), 914 of 4,736 one-day ski routes (19 %) and 116 of 538 snowshoe routes (22 %) have a line, routes of quality "great" far more often (78 %) than "medium" (14 %). Among the imported tours (December 16, 2026), 688 of 3,827 ski tours (18.0 %) and 102 of 501 snowshoe tours (20.4 %) have one, so about 4 in 5 tours would show "slope unknown".
- **Elevation model:** swissALTI3D's 2 m cloud-optimized GeoTIFFs, 1 km tiles of about 1 MB, found through the STAC API (`https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=…`; the newest year per tile counts). A sample of 25 lines: median 9 km and 8 tiles. About 10,000 tiles (5–10 GB) for all lines, streamed once on a runner and not kept; then only lines that changed in the weekly import.
- **Stored:** per leg, the steepest slope and the stretches over 30°, 35° and 40° with their elevation and aspect: under 1 KB per tour, about 1 MB in all, written by a workflow of its own after the Camptocamp import.

### On the map

- **Value:** results on a swisstopo map, colored by rating, with a slope > 30° layer; list and map stay in sync. The map always has the list as its accessible equivalent.
- **Sources:** swisstopo tiles (WMTS) and the slope layer, with MapLibre GL JS.
- **`/api/search`:** the map (and later the MCP endpoint) reads the results from a public route with CDN caching (`s-maxage` until the next nightly run, `stale-while-revalidate`), keyed by the full query.
- **Acceptance:** Playwright on desktop and phone with axe; list and map show the same tours; no horizontal scrolling.

### Later, in this order

1. **More snow data, optional:** where no station is near, snow cover from Copernicus Sentinel-2; and the new snow the stations measure (SLF's observers, MeteoSwiss `hns000d0`) next to the forecast new snow, shown like the snow depth. On December 16, 2026, 2,255 of 3,345 waypoints (67 %) had a station within reach; in a sample of 477 Swiss ski routes, 95 % of starts and 53 % of tops. Summits are what's missing.
2. **Disruptions and better joins:** SIRI-SX disruptions on opentransportdata.swiss (license still to check); where joined journeys come out much too long (rural stops, about 1.5 % of tour days more than 30 minutes, weighted by departures), more hubs or the busiest stops as origins of their own.
3. **Car travel:** travel by car as an alternative to public transport. Sources: the OSM road network (self-hosted routing or openrouteservice), parking from OSM.
4. **MCP endpoint:** the search for AI assistants, with sources and licenses in every response. No new source.
5. **English UI:** the pages in English, chosen by the visitor. The UI text is ready (`src/lib/i18n/en.ts` has the shape of `de.ts`); still German only are the content pages (privacy, legal, calculations), the region names in the bulletin links, and the bulletin PDF itself, as the avalanche run fetches only `/caaml/de/geojson`. SLF publishes the same bulletin in English: fetch `/caaml/en/geojson` too for the region names, and link the English PDF. No new source. French and Italian later, the same way: SLF's PDFs and MeteoSwiss's pages exist in both, so the links follow the UI language; what they need is their own dictionaries next to `de.ts` and `en.ts`, and SLF's region names in that language.
6. **Proprietary data or an SAC partnership, last:** SAC Tourenportal data and the SAC ski-route layer; hut availability and reservations, with which multi-day hut tours come.
   - **Camptocamp's multi-day routes, measured December 20, 2026:** of the Swiss routes listed for ski tours, hiking, mountain climbing and high tours, 709 give only durations of two days or more (ski 314, high tours 205, mountain climbing 126, hiking 64); the import leaves them out and keeps their records. Each is one route document, never split into days: its waypoints are an unordered list, and its line (24 of a random 60 have one) runs through the hut unbroken. Of the 60, 52 take two days and 39 have exactly one hut, mostly "to the hut, then the summit and back", so splitting at the hut gives their two legs.
   - **Route links:** 18 of the 60 link other routes (`associations.routes`, which `src/lib/sources/camptocamp/trim.ts` doesn't keep yet). The links mean "related", not "stages": a raid such as «Col du Pillon → Lenk» links its day stages (Pillon → Geltenhütte, Geltenhütte → Wildhornhütte, Wildhornhütte → Pörsenried), but also variants, and summits link the longer tours they are part of. They give candidate legs, without order or day; the order would come from chaining legs at a shared hut node, as the merging of sources matches nodes.
   - **For the data model:** a multi-day route stays one source record; its legs are derived (split at its huts, or chained from linked one-day routes) and marked as calculated. Legs then need a start and an end node (a hut is no access point), the tour's ID becomes the itinerary's, and travel, weather and the avalanche danger follow the days: day *n*'s points on the date plus *n* − 1, the way back from the last day's stop.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

## Sources for what comes next

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are described in ARCHITECTURE.md, "Sources".

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Elevation, slope, aspect | swisstopo swissALTI3D | Free open government data | Credit swisstopo | Slopes |
| Route lines | Camptocamp `geom_detail` (where it exists) | Free, no key | CC BY-SA 3.0 | Slopes, map |
| Measured new snow | SLF manual stations (measurement API), MeteoSwiss manual stations (`hns000d0`) | Free, no key | CC BY 4.0, credit SLF / MeteoSwiss | More snow data |
| Snow cover (optional) | Copernicus Sentinel-2 | Free | Credit Copernicus | More snow data |
| Disruptions | opentransportdata.swiss SIRI-SX | API key | Credit opentransportdata.swiss | Disruptions |
| Hiking routes and closures | ASTRA Wanderland Schweiz (`ch.astra.wanderland`) | Free open government data | Credit ASTRA | Hiking and mountain biking with merged sources |
| Mountain bike routes | ASTRA Mountainbikeland Schweiz (`ch.astra.mountainbikeland`) | Free open government data | Credit ASTRA, cantons | Hiking and mountain biking with merged sources |
| Hiking trails | swisstopo swissTLM3D hiking network; OSM | Free | Credit swisstopo; ODbL | Hiking and mountain biking with merged sources, map |
| Base map, overlays | swisstopo (geo.admin.ch) WMTS, slope > 30° | Free open government data | Credit swisstopo | Map |
| Roads, parking | OSM (self-hosted routing or openrouteservice) | Free | ODbL | Car travel |

### SLF (snow and avalanches)

| Data | Endpoint | Notes |
|---|---|---|
| Snow maps (new snow, snow depth, relative snow depth, snow profiles) | slf.ch | Viewer only: link, don't embed |

### Map (swisstopo)

Base maps and layers from geo.admin.ch as free open government data, with the credit "© swisstopo". Overlays: slopes over 30°, hiking trail network. swissALTI3D (the 2 m elevation model) gives the elevation of weather points and the slope and aspect along a route line. Links: map.geo.admin.ch with `center` and `z`. The map needs its credit on the map itself.

### OpenStreetMap

ODbL: credit "© OpenStreetMap contributors". Share-alike applies to a published derived database, not to a page that shows results. For hiking routes (merged with Camptocamp, Wanderland and swissTLM3D at leg level), via ferratas (`via_ferrata`), and roads and parking for car travel.

### Not yet checked

- SchweizMobil routes (check the license).
- hikr, Gipfelbuch: only with permission.
- SAC ski and snowshoe route layer, hut availability (hut-reservation.org) and the SAC Tourenportal: no public API; only through SAC, last.

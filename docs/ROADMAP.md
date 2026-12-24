# Roadmap

What Gipfelfenster does today, what is still open, and in which order. How things work is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** when something ships, it moves to "Done" as one line, and how it works goes into ARCHITECTURE.md. Each open item names the sources it adds, with their details below under "Sources for what comes next". Decisions stay while they hold and are updated when they change.

## Decisions

| Topic | Decision |
|---|---|
| Users | Public; travel starts from Zürich HB or a station the user picks |
| Season | Every tour type all year: ski and snowshoe tours, hiking, via ferrata, high tours, rock and ice climbing, mountain biking; more sources merged later |
| Travel time | Computed every night for the next 14 days from 60 hubs; a station that isn't a hub is joined through its 3 fastest hubs (ARCHITECTURE.md, "Scaling to many origins") |
| Start and end | Only routes with an access point and a stop within 2 km; a traverse also needs a second access point (its end). Travel time counts there and back |
| Duration | None: the app doesn't estimate how long a tour takes; the user judges whether the last journey home works |
| Ratings | Weather and conditions are rated good / fair / poor as hints with their reasons; the user filters on them. The app never says "safe" |
| Avalanches | For ski and snowshoe tours, high tours and ice climbing: the level of the regions the tour lies in joins the conditions rating, never lowered; from level 3 it is poor |
| Conditions | Measured snow and Camptocamp outings are shown, never rated; outings are shown and linked only (CC BY-NC-ND) |
| Access | Production is public; public routes that call a third party are cache-first and rate-limited |
| Language | German UI, i18n ready for English |

## Done

- **Ski and snowshoe tours that fit the day:** Camptocamp routes with a stop near the start and end, SAC grades, filters for grade, route type and ascent ([v1.0.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.0.0)).
- **Travel by public transport:** travel times from Zürich HB computed every night for 14 days; the shortest journey there (arriving by 12:00) and back (leaving between 14:00 and shortly after sunset); a date filter and a travel-time limit.
- **Weather and snow:** the MeteoSwiss forecast at every access point, summit and pass (four times a day); the weather and conditions ratings with their filters, tooltips and the calculations page; the sources on the legal page.
- **Avalanche danger:** SLF's bulletin twice a day for today and tomorrow; the level of each waypoint's region joins the conditions rating, never lowered; each waypoint links its region's bulletin.
- **Measured snow:** twice a day the latest snow depth of SLF's and MeteoSwiss's stations; each waypoint shows that of the nearest station within 5 km and 300 m of elevation next to the forecast, linked to the station.
- **Recent reports:** twice a day the Swiss outings on Camptocamp; each tour shows up to three of the last 14 days (date, the reporter's rating, snow line), each linked, or says there is none; a filter shows only tours with one.
- **Snow stations along the route:** ski and snowshoe tours with a line list the further stations near it, at elevations the waypoints' stations don't cover.
- **Weather along the route:** where a tour has a line, the weather rating also counts the forecast between the waypoints, so no place of the route is more than 3 km from one.
- **Your own home station:** travel from any Swiss stop, picked in the filters with suggestions as you type and kept in the URL; 60 hubs computed every night, other stops joined through their 3 fastest hubs, the hub named on the journey ([v1.10.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.10.0)).
- **Summer and climbing tours:** every Camptocamp tour type (hiking, via ferrata, high tours, rock and ice climbing, mountain biking), each with its own grade scale, weather limits and hours, and conditions (snow as a need or a hazard, wet rock, avalanche danger where it applies); crags and waterfalls as weather points; the weather from MeteoSwiss's own model files instead of Open-Meteo, without a limit on places.
- **Signposted mountain bike rides:** ASTRA's Mountainbikeland Schweiz, imported monthly: 430 rides, single routes and the stages of long ones, with their technique as S0–S2, high points read from the line, and one-way routes only in their direction.
- **Signposted hikes:** ASTRA's Wanderland Schweiz, imported monthly: 982 hikes, single routes and the stages of long ones, with their technique as T1 or T2–T3; barrier-free trails as T1.

## Open, in this order

### Hiking and mountain biking with merged sources

- **Value:** one entry for a tour that several sources have, or that one source has twice (a path that belongs to several signposted routes). The hikes and rides of Wanderland and Mountainbikeland are listed next to Camptocamp's, not merged yet.
- **Sources:** ASTRA's Wanderland and Mountainbikeland, already imported (path segments are also flagged as paved or unpaved, Mountainbikeland's as singletrail or not); swissTLM3D hiking trails (path class Wanderweg, Bergwanderweg, Alpinwanderweg; a map layer and a check of the grade, not tours); OSM (`sac_scale`, `via_ferrata` with `via_ferrata_scale`).
- **Code and schema:** each source in its own `sources/<source>/` folder and `import-<source>` workflow; stable own IDs, `leg_links` and activity profiles (see ARCHITECTURE.md, "Decisions for what comes next").
- **Merging at leg level:** summits and huts first, then routes. A candidate is the same leg when its line overlaps the other's within a 50 m buffer by at least about 70 % and the end points lie within 200 m. Merged legs keep every source; otherwise they stay separate. IDs stay stable, manual decisions persist, and when sources disagree both values are shown. The thresholds are tuned on a hand-checked sample.
- **Search at this size:** measure the cached size per activity after merging. Below about 10,000 tours per activity (about 1.5 MB compact), filtering in memory stays. Above that, the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.

### On the map

- **Value:** results on a swisstopo map, colored by rating, with a slope > 30° layer; list and map stay in sync. The map always has the list as its accessible equivalent.
- **Sources:** swisstopo tiles (WMTS) and the slope layer, with MapLibre GL JS.
- **`/api/search`:** the map (and later the MCP endpoint) reads the results from a public route with CDN caching (`s-maxage` until the next nightly run, `stale-while-revalidate`), keyed by the full query.
- **Acceptance:** Playwright on desktop and phone with axe; list and map show the same tours; no horizontal scrolling.

### Later, in this order

1. **Trail closures:** current closures and detours along the signposted routes, shown with the tour next to its conditions. A source and a job of its own.
2. **MCP endpoint:** the search for AI assistants, with sources and licenses in every response. No new source.
3. **English UI:** the pages in English, chosen by the visitor. The UI text is ready (`src/lib/i18n/en.ts` has the shape of `de.ts`); still German only are the content pages (privacy, legal, calculations), the region names in the bulletin links, and the bulletin PDF itself, as the avalanche run fetches only `/caaml/de/geojson`. SLF publishes the same bulletin in English: fetch `/caaml/en/geojson` too for the region names, and link the English PDF. No new source. French and Italian later, the same way: SLF's PDFs and MeteoSwiss's pages exist in both, so the links follow the UI language; what they need is their own dictionaries next to `de.ts` and `en.ts`, and SLF's region names in that language.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

## Sources for what comes next

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are described in ARCHITECTURE.md, "Sources".

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Route lines | Camptocamp `geom_detail` (where it exists) | Free, no key | CC BY-SA 3.0 | Map |
| Trail closures and detours | ASTRA, Sperrungen Wanderland (`ch.astra.wanderland-sperrungen_umleitungen`, geo.admin.ch API): line, reason, dates; at least 200 in December 2026 | Free open government data | Credit ASTRA, cantons | Trail closures |
| Hiking trails | swisstopo swissTLM3D hiking network; OSM | Free | Credit swisstopo; ODbL | Hiking and mountain biking with merged sources, map |
| Base map, overlays | swisstopo (geo.admin.ch) WMTS, slope > 30° | Free open government data | Credit swisstopo | Map |

### SLF (snow and avalanches)

| Data | Endpoint | Notes |
|---|---|---|
| Snow maps (new snow, snow depth, relative snow depth, snow profiles) | slf.ch | Viewer only: link, don't embed |

### Map (swisstopo)

Base maps and layers from geo.admin.ch as free open government data, with the credit "© swisstopo". Overlays: slopes over 30°, hiking trail network. swissALTI3D (the 2 m elevation model) gives the elevation of weather points. Links: map.geo.admin.ch with `center` and `z`. The map needs its credit on the map itself.

### OpenStreetMap

ODbL: credit "© OpenStreetMap contributors". Share-alike applies to a published derived database, not to a page that shows results. For hiking routes (merged with Camptocamp, Wanderland and swissTLM3D at leg level), and via ferratas (`via_ferrata`).

### Not yet checked

- SchweizMobil routes (check the license).
- hikr, Gipfelbuch: only with permission.

# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** when something ships, its item is deleted here, and how it works goes into ARCHITECTURE.md. A source that isn't used yet stands under "Sources" below until then.

## Open, in this order

### 1. More of the ski and snowshoe routes from swisstopo and the SAC

- **Branched lines:** 392 ski and snowshoe routes are left out because their line has several parts, for example an ascent with two starts. Each needs one way from a start to the target.
- **Listed twice:** the rule for the same tour needs a line, and Camptocamp has none for about 4 in 5 of its ski tours. An estimated few hundred tours therefore appear twice. Their details could link the other entry as "same summit".
- **Search at this size:** a tour type's cached tours must stay below 2 MB, the limit of Next's data cache; ski tours, the largest, take an estimated 1.25 MB with swisstopo's. Near the limit, the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.

### 2. More on the map

- **Layers:** the slopes over 30° and the hiking trail network (both swisstopo WMTS), switched on by the visitor.
- **All routes in view:** the lines of the tours in view once zoomed in, not only the chosen tour's.
- **Journeys and waypoints in the card:** the details the list's rows have.

### 3. Notices along the route

Shown with the tour, each with its source and date, and never rated: whether a notice matters is for the user to judge. One shared step finds which routes cross which notices. A tour without a line is checked at its waypoints only, and the page says so.

1. **Trail closures:** closures and detours on hiking and mountain bike routes, with reason and dates.
2. **Wildlife zones:** rest zones with their closed season and rules, such as "marked routes only". Matters most for ski and snowshoe tours. The page must say where a canton's data is missing.
3. **Firing notices:** the danger zones of the army's firing ranges, linked to the notice with its days and times.

### 4. Signposted winter trails

- **Snowshoe trails:** 423 easy, medium and difficult ones, for the existing tour type. Their three levels need a mapping to the WT scale.
- **Winter hiking trails:** 687, without a grade. A new tour type, with limits and a filter of its own.
- **Links:** 202 of the snowshoe and 509 of the winter hiking trails have no page on SchweizMobil, so what they link to is open.

### 5. MCP endpoint

The search for AI assistants, with sources and licenses in every response.

### 6. English UI

The pages in English, chosen by the visitor. `src/lib/i18n/en.ts` is ready; still German only are the content pages (privacy, legal, calculations), and the avalanche bulletin's region names and PDF, which SLF also publishes in English (`/caaml/en/geojson`). French and Italian could follow the same way, each with its own dictionary.

### 7. Tours without a public transport stop

The imports leave out a tour without a stop within 2 km of its start and end, and the search hides one without a connection that day. The ratings don't need a stop, only the travel time does. In December 2026 this left out 786 of swisstopo's routes (414 with an end at a hut, 254 at a summit, 101 at 2 to 5 km from a stop, 16 farther) and up to 2,663 of Camptocamp's.

- **Import them all,** with how each starts: at a stop, at a hut, on a summit, elsewhere or unknown. The import of two-day routes, which Camptocamp has 575 of, stays with item 8.
- **A filter of their own,** off by default: tours without a stop. Instead of a travel time, the tour says where it starts and how far the nearest stop is.
- **Descents as a type of their own,** next to round trip and traverse. Without a lift their ascent is unknown, not 0 m, or they would pass a filter for easy tours.
- **Starts from the line:** Camptocamp often names no access point (1,548 routes) or only one for a traverse (660). About 1 in 5 of its routes has a line that can supply the missing end, marked as calculated: for 73 of 914 ski tours with a line, it leads to a stop. A start isn't guessed from a title.
- **Outside the elevation model:** four swisstopo routes run partly in Italy, beyond DHM25, and the import needs elevations to tell the start from the target. Another elevation model could fill the gap.
- **Abroad:** the avalanche bulletin covers only Switzerland and Liechtenstein, so that rating can be missing.
- **Size:** more tours per type, so the 2 MB limit in item 1 comes first.

### 8. Tours joined from several routes

Many routes without a stop at both ends are parts of a tour:

- **Other ways down:** 316 of swisstopo's descents start at a summit without a stop, and for 297 of them there is an ascent route to the same summit. As a first step, the ascent's details link them.
- **Up one way, down another, in a day:** both as one tour, with its own travel time and weather.
- **Two days with a night at a hut:** about 330 routes start at a hut, and for 216 of them there is a tour up to that hut. 33 descents start or end at a hut, so the hut can come after the summit too.
- **What it needs:** routes joined where one ends and the next starts, at a summit or a hut (the tables `itineraries` and `itinerary_legs` exist). Two days also need travel and weather over two dates. Still to decide: join only what a source describes as belonging together, or any two routes that meet. There is no public source for hut availability.

## Sources

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are in ARCHITECTURE.md, "Sources".

### For the open items

IDs are those of data.geo.admin.ch and map.geo.admin.ch. "Open use" means [opendata.swiss's terms](https://opendata.swiss/en/terms-of-use#terms_by): free, with credit.

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Base map, slopes over 30° | swisstopo, WMTS (`ch.swisstopo.hangneigung-ueber_30`) | Free, no key | Credit swisstopo | 2 |
| Hiking trail network | swisstopo, `ch.swisstopo.swisstlm3d-wanderwege` | WMTS, GeoPackage | Credit swisstopo | 2 |
| Closures and detours | ASTRA, `ch.astra.wanderland-sperrungen_umleitungen` and `ch.astra.mountainbikeland-sperrungen_umleitungen` | geo.admin.ch API; no file found | Open use, credit ASTRA and the cantons | 3 |
| Wildlife rest zones | Cantons, on [geodienste.ch](https://www.geodienste.ch/services/wildruhezonen); as a map layer FOEN, `ch.bafu.wrz-wildruhezonen_portal` | Free for 15 cantons and Liechtenstein; on request in NW and OW; not offered in AG, AI, BS, GE, JU, NE, SH, TG and ZH | Per canton, to check | 3 |
| Firing notices | Swiss Armed Forces, `ch.vbs.schiessanzeigen` | CSV and geodata, updated daily | None stated: ask | 3 |
| Signposted snowshoe trails | ASTRA, `ch.astra.schneeschuhwanderwege` | GeoPackage, 11 MB | Open use, credit ASTRA and the cantons | 4 |
| Winter hiking trails | ASTRA, `ch.astra.winterwanderwege` | GeoPackage, 14 MB | Open use, credit ASTRA and the cantons | 4 |

### Usable, coverage in Switzerland not checked

- **OpenStreetMap:** via ferratas (`via_ferrata_scale`) and hiking grades (`sac_scale`). ODbL: credit "© OpenStreetMap contributors"; share-alike applies to a published derived database, not to a page that shows results.
- **OpenBeta:** climbing areas and routes, CC0, GraphQL API.
- **Refuges.info:** huts, CC BY-SA, API without a key.

### Only with permission

- **SAC route portal and hut availability** (hut-reservation.org): no public API.
- **Outdooractive:** an API under business terms.
- **hikr, Gipfelbuch:** no terms for reuse found.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

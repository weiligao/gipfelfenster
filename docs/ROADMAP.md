# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". A source that isn't used yet stands under "Sources" below until it is.

## Open, in this order

### 1. Checking the imported tours

Every tour of every source is imported since December 2026, and filters decide what is listed. The database then took 439 MB of 1 GB on Neon's free plan, most of it travel times; the summaries of the import and weather jobs show it.

- **Known errors in the tours (cross-check of December 2026):**
  - **Ascent from elsewhere:** about 820 of 7,863 Camptocamp day tours state an ascent that is much less than from our start to the top; for about 340 it fits a linked hut (Allalinhorn: from the Britanniahütte, while the tour starts in Saas-Fee). They look shorter than they are.
  - **Stops missing from the timetable data:** 171 starts and ends have an official stop within 2 km that our timetable data lacks, mostly chairlifts and seasonal buses, so those tours have no travel time.
  - **Sattelhorn:** the start of the SAC's tour is wrong.
- **Search at this size:** near the 2 MB a cache entry may have (ARCHITECTURE "Request flow"), the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.

### 2. More on the map

- **Layers:** the slopes over 30° and the hiking trail network (both swisstopo WMTS), switched on by the visitor.
- **All routes in view:** the lines of the tours in view once zoomed in, not only the chosen tour's.
- **Journeys and waypoints in the card:** the details the list's rows have.
- **More ski routes, as lines only:** swisstopo's 9,031 lines without a name or values.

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

### 7. Tours joined from several routes

Many routes are parts of a longer tour. The tour kind "stage" marks them, and a tour's page lists what one can do before and after it. Until they are joined, a tour of several days is rated for one day only.

- **Two days with a night at a hut:** Täsch – Täschhütte, the summit and back to the hut, then down to Täsch. About 330 of swisstopo's routes start at a hut, and for 216 of them there is a tour up to that hut.
- **Through a hut:** Jungfraujoch – Konkordiahütte – Fiescheralp. 33 descents start or end at a hut, so the hut can come after the summit too.
- **Up one way, down another, in a day:** both as one tour, with its own travel time and weather.
- **What it needs:** routes joined where one ends and the next starts, at a summit or a hut (the tables `itineraries` and `itinerary_legs` exist). Two days also need travel and weather over two dates.
- **Hints from Camptocamp:** its routes link related ones (`associations.routes`), stages as well as variants, without an order. The import doesn't keep these links yet.
- **Still to decide:** join only what a source describes as belonging together, or any two routes that meet. There is no public source for hut availability.

### 8. More about a tour

- **The SAC's times:** swisstopo's files state the ascent time of 86 % of the ski and nearly all snowshoe routes, and the descent time of the snowshoe routes. They aren't imported yet.
- **Glaciers:** which glacier a tour crosses, from its line and swissNAMES3D's 760 glacier areas; shown as information only.
- **The best of several stops:** the travel time goes to the nearest stop, even when one a little farther has better connections. Needs the travel times of a few stops per start, and a rough time for the walk.
- **Car parks:** for visitors who drive. swisstopo's 862 are mostly those at stations; OpenStreetMap may have those at trailheads.
- **The approach of a climb:** a link to Camptocamp's description of the way to the crag. 615 of its 1,781 rock climbs name neither a starting point nor an approach (December 2026, found by words in the text), most of them single-pitch. Its 145 entries titled "Accès pédestre" describe that way; 52 have a real text, and they share a crag with 133 climbs. Linking the crag's own page may help more climbs; how many of those pages describe the way isn't checked.

### 9. Ratings tuned with data (postponed)

- **First the limits:** how many tours are rated good, fair and poor and which value decides, then example days the owner rates without seeing the app's rating, some of them held back to check the new limits.
- **Then the forecast:** a daily history of forecast and measurement at the stations shows systematic errors, not where a limit belongs. It needs a few months, and past forecasts aren't kept today.
- **Not from Camptocamp's outings:** their license rules out derived scores. The avalanche limit isn't tuned from tours that went well.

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

- **SAC route portal:** its pages have what swisstopo's files lack: warnings about a route's condition (such as a closed route), the start and end stations and the description. The [SAC's API portal](https://portal.api.sac-cas.ch) gives access on request.
- **Hut availability** (hut-reservation.org): no public API.
- **Outdooractive:** an API under business terms.
- **hikr, Gipfelbuch:** no terms for reuse found.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

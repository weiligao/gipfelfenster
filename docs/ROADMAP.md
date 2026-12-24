# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** when something ships, its item is deleted here, and how it works goes into ARCHITECTURE.md. A source that isn't used yet stands under "Sources" below until then.

## Open, in this order

### 1. Ski and snowshoe routes from swisstopo and the SAC

- **Value:** 3,060 ski tours and 392 snowshoe tours, each with its target, SAC grade, line and a link to its page in the SAC route portal; 2,757 of the ski tours and 391 of the snowshoe tours also state their ascent. Every tour has a line, against about 1 in 5 of Camptocamp's, so forecasts along the route, snow stations and the map gain most here.
- **Imported:** only tours with route information. The files hold another 7,528 ski and 1,503 snowshoe lines without a name or grade.
- **To settle first:**
  - **Same tour, without a line:** the rule compares lines (`src/lib/tours/same-tour.ts`), so it can't match the 4 in 5 Camptocamp ski tours without one, and many tours would appear twice. A second rule compares places: every waypoint of the tour lies close to the other's line, start, end and highest point agree, and ascent and grade don't contradict. Where both have a line, the lines decide.
  - **Variants stay apart:** two routes can share start and summit but climb different slopes. Where several routes fit, the tour stays on its own: a tour listed twice does less harm than a hidden route.
  - **Tested first** on pairs whose answer the lines already give, with the line of one left out, and on a hand-checked sample.
  - **Tour types:** the rule works for any type and is switched on per type once tested: ski and snowshoe tours first, then hiking, where about 1,600 of Camptocamp's 2,461 hikes have no line. Mountain biking has too few to matter, and the climbing and alpine types have only one source.
  - **Borrowed line:** a matched Camptocamp tour could use the other's line for forecasts, snow stations and the map, credited to its source.
  - **Which entry is listed** when both have the tour: Camptocamp has the reports, the SAC portal the maintained description.
  - **Start and end:** the data names the target, not the start. It has to come from the line's ends.
- **Search at this size:** measure the cached size per activity. Below about 10,000 tours per activity (about 1.5 MB compact), filtering in memory stays. Above that, the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.

### 2. On the map

- **Value:** results on a swisstopo map, colored by rating, with the slopes over 30° and the hiking trail network as layers; list and map stay in sync. The map always has the list as its accessible equivalent.
- **Built with:** MapLibre GL JS, with the credit "© swisstopo" on the map itself. Route lines are already stored (`leg_lines`).
- **`/api/search`:** the map (and later the MCP endpoint) reads the results from a public route with CDN caching (`s-maxage` until the next nightly run, `stale-while-revalidate`), keyed by the full query.
- **Acceptance:** Playwright on desktop and phone with axe; list and map show the same tours; no horizontal scrolling.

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

## Sources

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are in ARCHITECTURE.md, "Sources".

### For the open items

IDs are those of data.geo.admin.ch and map.geo.admin.ch. "Open use" means [opendata.swiss's terms](https://opendata.swiss/en/terms-of-use#terms_by): free, with credit.

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Ski routes | swisstopo with the SAC, `ch.swisstopo-karto.skitouren` | GeoPackage, 20 MB, updated yearly | Open use, credit swisstopo; some lines name another source (`source_txt`) | 1 |
| Snowshoe routes | swisstopo with the SAC, `ch.swisstopo-karto.schneeschuhrouten` | GeoPackage, 5 MB, updated yearly | Open use, credit swisstopo | 1 |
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

# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". A source that isn't used yet stands under "Sources" below until it is.

## Open, in this order

### 1. Simple import rules, every tour, clear filters

Decided in December 2026: trust what a source states, import every tour, and let filters decide what is listed. "Import: swisstopo" first runs in production once 1.1 to 1.4 are released.

#### 1.1 Type and values of swisstopo's routes

- **Type from the stated values:** equal ascent and descent, or no descent stated, is a round trip; different values are one way; no ascent stated is one way, down. A loop is always a round trip. Equal values with a line that goes on past the target and ends elsewhere (more than 500 m from the start) are a traverse: 13 routes. Descents with equal values (39 routes) are round trips too.
- **Values as stated,** never calculated or copied; a missing one is "not stated".
- **Descent not drawn:** 159 routes state another descent than their line shows (Kronberg from Schwägalp: 520 m up, 980 m down). One way, end unknown, labeled as such.
- **Nothing from a tour's name:** names are unreliable, so the code that reads them goes.

#### 1.2 Merging order and links

- **Camptocamp's missing descent** stays "not stated" instead of being copied from the ascent.
- **Shown first:** swisstopo before Camptocamp for ski and snowshoe tours, SchweizMobil before Camptocamp for hiking and mountain biking. Camptocamp's recent reports and named waypoints are kept. Only tours with a line on both sides and the same type are merged; another way down is another tour.
- **"Sources" in the details:** every source of the tour, its grade where it differs, and a note where the page needs a login. Of the SAC's pages sampled in December 2026, those of huts were free (6 of 6), most others not (ski 1 of 12, snowshoe 1 of 6 free).
- **"More routes" in the details:** the SAC's other routes to the same target (same `sactid` and activity; 838 targets have several, at most 7). They open in Gipfelfenster.

#### 1.3 Named places on the route

Summits, passes and huts from swissNAMES3D instead of calculated high points, where there is one: 37 % of Wanderland's high points have a named place within 200 m. The SAC numbers its huts from 2147000000, which tells a hut from a summit without reading names.

#### 1.4 Every tour, with filters

- **Left out so far:** Camptocamp's routes without an access point (1,548), traverses with one known end (660), routes of two days or more (575) and those without a stop within 2 km (455); 869 of swisstopo's, 73 of Wanderland's and 2 of Mountainbikeland's without a stop; 8 of swisstopo's with a gap in the line or partly outside the elevation model.
- **Not tours:** swisstopo's 9,031 lines without a name or values, Mountainbikeland's 73 feeders, Camptocamp's paragliding and slacklining.
- **Tour kind:** "day tour by public transport" (the default), "stage" (starts or ends at a hut or on a summit without a stop) and "no public transport or unknown".
- **Other filters:** duration in days, a chip for an unknown grade, and an open ascent or rating filter that includes tours without a value. The switch for tours without a value goes.
- **Starts:** a missing start or end comes from the line, a hut or the crag's position, never from the title.
- **Abroad:** the avalanche bulletin covers only Switzerland and Liechtenstein, so that rating can be missing.
- **Search at this size:** a tour type's cached tours must stay below 2 MB, the limit of Next's data cache; ski tours, the largest, take an estimated 1.4 MB before this change. Near the limit, the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory.
- **Database size:** an estimated 320 to 520 MB afterwards, of 1 GB on Neon's free plan; travel times take the most.

#### 1.5 Data check filter (temporary)

To check the imports by hand, and removed when that is done:

- **Missing values:** only tours that lack a stop, start or end, grade, ascent, descent or line.
- **Merged tours:** only tours merged from several entries, with a link to each source to compare them.
- **By source:** only tours from one source.

#### 1.6 One list of snow stations

Every station within 5 km and 300 m of elevation of the route, without the rule that keeps them 300 m of elevation apart: only 48 of 3,444 ski and snowshoe tours have more than two nearby.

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

Many routes are parts of a longer tour. The tour kind "stage" (1.4) marks them.

- **Two days with a night at a hut:** Täsch – Täschhütte, the summit and back to the hut, then down to Täsch. About 330 of swisstopo's routes start at a hut, and for 216 of them there is a tour up to that hut.
- **Through a hut:** Jungfraujoch – Konkordiahütte – Fiescheralp. 33 descents start or end at a hut, so the hut can come after the summit too.
- **Up one way, down another, in a day:** both as one tour, with its own travel time and weather.
- **What it needs:** routes joined where one ends and the next starts, at a summit or a hut (the tables `itineraries` and `itinerary_legs` exist). Two days also need travel and weather over two dates.
- **Hints from Camptocamp:** its routes link related ones (`associations.routes`), stages as well as variants, without an order. The import doesn't keep these links yet.
- **Still to decide:** join only what a source describes as belonging together, or any two routes that meet. There is no public source for hut availability.

### 8. Ski tours listed twice

Merging needs a line on both sides, and Camptocamp has none for about 4 in 5 of its ski tours, so an estimated 400 to 500 appear twice. Tested in December 2026: no rule without a line is good enough (the best was wrong for 20 of 66 matches). Their details could link the other entry as "same summit" without hiding either.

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
| Names of summits, passes and huts | swisstopo, swissNAMES3D (`ch.swisstopo.swissnames3d`) | CSV, 33 MB, yearly | Open use, credit swisstopo | 1.3 |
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

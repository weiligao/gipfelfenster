# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". A source that isn't used yet stands under "Sources" below until it is.

## Open, in this order

**What waits for what:** the languages touch every page, so changes to the pages come first. Favorites wait for the languages, winter hiking trails for the snowshoe trails' import, and the notices for the map layers they are shown on. The rest can start any time; changes to the database go one after another.

### 1. More on the map

- **Layers:** the slopes over 30° and the hiking trail network (both swisstopo WMTS), switched on by the visitor. The network (swissTLM3D) has paths, not tours, so it is never imported as tours.
- **All routes in view:** the lines of the tours in view once zoomed in, not only the chosen tour's.
- **Journeys and waypoints in the card:** the details a tour's page has.
- **More ski routes, as lines only:** swisstopo's 9,031 lines without a name or values.

### 2. Notices along the route

Shown with the tour, each with its source and date, and never rated: whether a notice matters is for the user to judge. One shared step finds which routes cross which notices. A tour without a line is checked at its waypoints only, and the page says so.

1. **Trail closures:** closures and detours on hiking and mountain bike routes, with reason and dates.
2. **Wildlife zones:** rest zones with their closed season and rules, such as "marked routes only". Matters most for ski and snowshoe tours. The page must say where a canton's data is missing.
3. **Firing notices:** the danger zones of the army's firing ranges, linked to the notice with its days and times.

### 3. Signposted winter trails

ASTRA's files have one table each, without stages. Many ends have no name, so they need swisstopo's.

1. **Snowshoe trails:** 423, as another source of the existing tour type, merged with the SAC's and Camptocamp's tours by the rules for the same tour. Their levels (256 easy, 145 medium, 22 difficult) need a mapping to the WT scale, probably WT1 to WT3.
2. **Winter hiking trails:** 687, without a grade. A new tour type, with limits and a filter of its own.

- **Links:** 202 of the snowshoe and 509 of the winter hiking trails have no page on SchweizMobil, so what they link to is open. The others have one in German, French, Italian and English.

### 4. MCP endpoint

The search for AI assistants, with sources and licenses in every response.

### 5. Four languages

The pages in German, English, French and Italian, chosen by the visitor.

- **Addresses:** German stays at `/`, the others get `/en`, `/fr` and `/it`; `/de/…` redirects to `/…`.
- **Choice:** a menu in the header that keeps the page and the filters, and a bar that suggests the browser's language without redirecting, both like UtoTouren's.
- **Texts:** `src/lib/i18n/en.ts` is ready, French and Italian need a dictionary each. The page on how Gipfelfenster calculates is German only and gets translated too. The privacy and legal pages stay in German, as on UtoTouren: a visitor who comes from another language sees a notice in that language that the page is in German.
- **Links to sources:** to the page in the visitor's language where there is one. SLF's bulletin (region names as `/caaml/<language>/geojson`, and the PDF) and MeteoSwiss's forecast pages answer in all four (December 2026). swisstopo's files have the address of the SAC's page in all four, and SchweizMobil has a path of its own per language. SBB's in French and Italian aren't checked.
- **Tour titles:** the source's in the visitor's language, otherwise the original, marked with its language.
  - **Coverage (December 2026):** of the SAC's 3,452 routes 92 % have a German title, 29 % a French, 16 % an Italian and 9 % an English one. Of 800 Camptocamp routes from its lists (not a random sample), about 3 % have a German title and about 5 % one in more than one of the four languages; most have only a French one. ASTRA has one name per route and stage; "Etappe" is our word.
  - **Storage:** `legs.title` and `legs.lang` stay, and a nullable JSON column holds only the extra titles by language. Camptocamp's lists say in `available_langs` which routes need another request. What reads a title to find the direction, ends, variants or stages keeps reading `title`; the search looks in both.

### 6. Tours joined from several routes

A tour's page lists what one can do before and after it, and the visitor puts stages together on a page of their own (ARCHITECTURE "A tour put together"). The list still rates and filters every stage alone.

- **Search for several days:** for example two days with good weather on both. Needs combinations in the list, which no source describes; a stage often has two others at an open end, and up to 12.
- **From the hut on:** a tour from the valley to a hut doesn't list the tours that start there, only the other way around.
- **Hints from Camptocamp:** its routes link related ones (`associations.routes`), stages as well as variants, without an order. The import doesn't keep these links yet.

### 7. More about a tour

- **Times stated by the source:** the ascent and descent times, on the tour's page only and named as the source's; not in the list, the filters or the ratings. The app still calculates none ("No durations" in ARCHITECTURE changes with this). swisstopo's files state the ascent time of 86 % of the ski and nearly all snowshoe routes, and the descent time of the snowshoe routes. ASTRA's state times too; how many isn't checked.
- **Links to huts and lifts:** to a hut's own website, and to that of a lift's operator, where the data has one. Whether the links work has to be checked, as some are old (counts of December 2026).
  - **Huts:** Camptocamp has one for 10 of 15 sampled, OpenStreetMap for 439 of 655.
  - **Lifts:** the timetable's `agency.txt` has a link per operator, but for 241 of 490 it is only sbb.ch. OpenStreetMap has one for 66 of 816 lifts.
- **Glaciers:** which glacier a tour crosses, from its line and swissNAMES3D's 760 glacier areas; shown as information only.
- **The walk to the stop:** distances are straight lines, so the next stop used on a day without a connection at the nearest can be across a valley (Finhaut for the climbs at Trient, Lax for those near Ernen, Verdasio for Rasa) or far below or above (Kandersteg for Allmenalp, Seelisberg for Rütli): about 25 of 387 tours in December 2026. Needs the time of the walk, from a path network, or at least the stops' elevations.
- **Car parks:** for visitors who drive. swisstopo's 862 are mostly those at stations; OpenStreetMap may have those at trailheads.
- **Huts abroad:** swissNAMES3D ends near the border, so a hut in Italy, France or Austria is only a waypoint where a Camptocamp route links it (such as the Rifugio Aosta). First count the tours that would gain one, mostly SAC tours across the border. Sources: OpenStreetMap or Refuges.info (see "Usable, coverage in Switzerland not checked").
- **The approach of more climbs:** only climbs at the 23 crags whose approach is a described entry of its own on Camptocamp link it (137 climbs in December 2026). 615 of its 1,781 rock climbs name neither a starting point nor an approach, most of them single-pitch. Linking the crag's own page may help them; how many of those pages describe the way isn't checked.
- **Clean-up once 1.27.0 is live:** `saveRecentReports` (`src/server/reports/store.ts`) no longer needs to write the empty `snowFromM`, which only 1.26.0 reads.

### 8. Favorites

Tours marked as favorites, and a filter for them, for visitors signed in with Google or a passkey, like UtoTouren, whose code for accounts and favorites can be the start.

- **Account:** without a name or an email address, deleted by the user or after two years without use. It would be the first personal data the app stores, so it needs the `privacy-check` skill and new text on the privacy page.
- **Storage, to decide:** Postgres holds what is durable here; UtoTouren keeps accounts in Redis.
- **Which tour:** the source's ID and the activity, as a tour that is withdrawn and comes back gets a new ID of ours.
- **Google:** needs an OAuth client set up by the owner.

### 9. Clean-up

- **Tours with wrong values (cross-check of December 2026):**
  - **Ascent from elsewhere:** about 820 of 7,863 Camptocamp day tours state an ascent that is much less than from our start to the top; for about 340 it fits a linked hut (Allalinhorn: from the Britanniahütte, while the tour starts in Saas-Fee). They look shorter than they are.
  - **Loops with an unknown end:** about 45 Camptocamp tours call themselves a loop in the title ("en boucle", "anello"), but Camptocamp has them as a traverse with one access point, so their end isn't known and they have no travel time.
  - **Sattelhorn:** the start of one of the SAC's tours is wrong; which one wasn't noted. Probably the one from the Fusshornbiwak, which has no name there, as the bivouac isn't in swisstopo's names.
- **Data check filter:** the temporary filter (`src/lib/tours/data-check.ts`) goes once the imports are checked by hand.
- **Search at this size:** near the 2 MB a cache entry may have (ARCHITECTURE "Request flow"), the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory. The database took 439 MB of 1 GB on Neon's free plan in December 2026, most of it travel times; the summaries of the import and weather jobs show it.

## Sources

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are in ARCHITECTURE.md, "Sources".

### For the open items

IDs are those of data.geo.admin.ch and map.geo.admin.ch. "Open use" means [opendata.swiss's terms](https://opendata.swiss/en/terms-of-use#terms_by): free, with credit.

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Slopes over 30° | swisstopo, WMTS (`ch.swisstopo.hangneigung-ueber_30`) | Free, no key | Credit swisstopo | 1 |
| Hiking trail network | swisstopo, `ch.swisstopo.swisstlm3d-wanderwege` | WMTS, GeoPackage | Credit swisstopo | 1 |
| Closures and detours | ASTRA, `ch.astra.wanderland-sperrungen_umleitungen` and `ch.astra.mountainbikeland-sperrungen_umleitungen` | geo.admin.ch API; no file found | Open use, credit ASTRA and the cantons | 2 |
| Wildlife rest zones | Cantons, on [geodienste.ch](https://www.geodienste.ch/services/wildruhezonen); as a map layer FOEN, `ch.bafu.wrz-wildruhezonen_portal` | Free for 15 cantons and Liechtenstein; on request in NW and OW; not offered in AG, AI, BS, GE, JU, NE, SH, TG and ZH | Per canton, to check | 2 |
| Firing notices | Swiss Armed Forces, `ch.vbs.schiessanzeigen` | CSV and geodata, updated daily | None stated: ask | 2 |
| Signposted snowshoe trails | ASTRA, `ch.astra.schneeschuhwanderwege` | GeoPackage, 11 MB | Open use, credit ASTRA and the cantons | 3 |
| Winter hiking trails | ASTRA, `ch.astra.winterwanderwege` | GeoPackage, 14 MB | Open use, credit ASTRA and the cantons | 3 |

### Usable, coverage in Switzerland not checked

- **OpenStreetMap:** via ferratas (`via_ferrata_scale`), hiking grades (`sac_scale`) and the websites of huts and lifts (counts in item 7). ODbL: credit "© OpenStreetMap contributors"; share-alike applies to a published derived database, not to a page that shows results.
- **OpenBeta:** climbing areas and routes, CC0, GraphQL API.
- **Refuges.info:** huts, CC BY-SA, API without a key.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

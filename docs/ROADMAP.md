# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". A source that isn't used yet stands under "Sources" below until it is.

## Open, in this order

**What waits for what:** the languages touch every page, so changes to the pages come first. Favorites wait for the languages. The rest can start any time; changes to the database go one after another.

### 1. Notices along the route

Shown with the tour, each with its source and date, and never rated: whether a notice matters is for the user to judge. Trail closures and firing notices are done (ARCHITECTURE "Trail closures", "Firing notices"); their matching (`src/lib/notices/crossing.ts`) also finds the areas a tour leads through. A tour without a line is checked at its waypoints only, and the page says so.

- **Wildlife zones:** rest zones with their closed season and rules, such as "marked routes only". Matters most for ski and snowshoe tours. The map has them as a layer (ARCHITECTURE "The page", "Layers"); a notice per tour is a later idea. It needs the zones' outlines, so the cantons' terms (see "Sources"). 170 of the zones have the rule "other", and some seasons are free text ("En cas de neige").

### 2. Four languages

The pages in German, English, French and Italian, chosen by the visitor.

The trail closures have their texts in all four; the import keeps German and English (`src/lib/sources/astra-closures/closures.ts`).

- **Addresses:** German stays at `/`, the others get `/en`, `/fr` and `/it`; `/de/…` redirects to `/…`.
- **Choice:** a menu in the header that keeps the page and the filters, and a bar that suggests the browser's language without redirecting, both like UtoTouren's.
- **Texts:** `src/lib/i18n/en.ts` is ready, French and Italian need a dictionary each. The pages on how Gipfelfenster calculates and on the MCP endpoint are German only and get translated too. The privacy and legal pages stay in German, as on UtoTouren: a visitor who comes from another language sees a notice in that language that the page is in German.
- **Links to sources:** to the page in the visitor's language where there is one. SLF's bulletin (region names as `/caaml/<language>/geojson`, and the PDF) and MeteoSwiss's forecast pages answer in all four (December 2026). swisstopo's files have the address of the SAC's page in all four, and SchweizMobil has a path of its own per language. SBB's in French and Italian aren't checked.
- **Tour titles:** the source's in the visitor's language, otherwise the original, marked with its language.
  - **Coverage (December 2026):** of the SAC's 3,452 routes 92 % have a German title, 29 % a French, 16 % an Italian and 9 % an English one. Of 800 Camptocamp routes from its lists (not a random sample), about 3 % have a German title and about 5 % one in more than one of the four languages; most have only a French one. ASTRA has one name per route and stage; "Etappe" is our word.
  - **Storage:** `legs.title` and `legs.lang` stay, and a nullable JSON column holds only the extra titles by language. Camptocamp's lists say in `available_langs` which routes need another request. What reads a title to find the direction, ends, variants or stages keeps reading `title`; the search looks in both.

### 3. Tours joined from several routes

A tour's page lists what one can do before and after it, and the visitor puts stages together on a page of their own (ARCHITECTURE "A tour put together"). The list still rates and filters every stage alone.

- **Hints from Camptocamp:** its routes link related ones (`associations.routes`), stages as well as variants, without an order. The import doesn't keep these links yet.

### 4. More about a tour

- **Times and distance stated by the source:** the ascent and descent times, or the walking time each way for signposted routes, and the length of the route, on the tour's page only and named as the source's; not in the list, the filters or the ratings. The app still calculates none ("No durations" in ARCHITECTURE changes with this). swisstopo's files state the ascent time of 86 % of the ski and nearly all snowshoe routes, and the descent time of the snowshoe routes. ASTRA's files state the length of all 423 snowshoe and 687 winter hiking trails (`LaengeR`, in km) and the walking time in both directions (`ZeitStZiR` and `ZeitZiStR`, in minutes); 0 means that none is stated (1 winter hiking trail, and 2 snowshoe trails on the way back). Which of the other files state times and lengths isn't checked.
- **Links to huts and lifts:** to a hut's own website, and to that of a lift's operator, where the data has one. Whether the links work has to be checked, as some are old (counts of December 2026).
  - **Huts:** Camptocamp has one for 10 of 15 sampled, OpenStreetMap for 439 of 655.
  - **Lifts:** the timetable's `agency.txt` has a link per operator, but for 241 of 490 it is only sbb.ch. OpenStreetMap has one for 66 of 816 lifts.
- **The walk to the stop:** distances are straight lines, so the next stop used on a day without a connection at the nearest can be across a valley (Finhaut for the climbs at Trient, Lax for those near Ernen, Verdasio for Rasa) or far below or above (Kandersteg for Allmenalp, Seelisberg for Rütli): about 25 of 387 tours in December 2026. Needs the time of the walk, from a path network, or at least the stops' elevations.
- **Car parks:** for visitors who drive. swisstopo's 862 are mostly those at stations; OpenStreetMap may have those at trailheads.
- **Huts abroad:** swissNAMES3D ends near the border, so a hut in Italy, France or Austria is only a waypoint where a Camptocamp route links it (such as the Rifugio Aosta). First count the tours that would gain one, mostly SAC tours across the border. Sources: OpenStreetMap or Refuges.info (see "Usable, coverage in Switzerland not checked").
- **The approach of more climbs:** only climbs at the 23 crags whose approach is a described entry of its own on Camptocamp link it (137 climbs in December 2026). 615 of its 1,781 rock climbs name neither a starting point nor an approach, most of them single-pitch. Linking the crag's own page may help them; how many of those pages describe the way isn't checked.
- **Weather as a map layer:** precipitation and clouds on the chosen day, morning and afternoon, up to 5 days ahead. MeteoSwiss has no forecast layer on geo.admin.ch (December 2026), so the weather job would draw it from the ICON grid it already downloads (CC BY). Open: where the images are stored and how large they get.
- **Clean-up once 1.27.0 is live:** `saveRecentReports` (`src/server/reports/store.ts`) no longer needs to write the empty `snowFromM`, which only 1.26.0 reads.

### 5. Favorites

Tours marked as favorites, and a filter for them, for visitors signed in with Google or a passkey, like UtoTouren, whose code for accounts and favorites can be the start.

- **Account:** without a name or an email address, deleted by the user or after two years without use. It would be the first personal data the app stores, so it needs the `privacy-check` skill and new text on the privacy page.
- **Storage, to decide:** Postgres holds what is durable here; UtoTouren keeps accounts in Redis.
- **Which tour:** the source's ID and the activity, as a tour that is withdrawn and comes back gets a new ID of ours.
- **Google:** needs an OAuth client set up by the owner.

### 6. Clean-up

- **Tours with wrong values (cross-check of December 2026):**
  - **Ascent from elsewhere:** about 820 of 7,863 Camptocamp day tours state an ascent that is much less than from our start to the top (Allalinhorn: 1,100 m, from the Britanniahütte, while the tour starts in Saas-Fee). In a sample of 84, about 40 % count it from a hut, 30 % from a higher place such as the end of a road and 20 % from the top of a lift. Decided: Camptocamp's value stays, also in the filter and the sorting, and a note next to it says from where it is counted.
    - **From where:** the route's lowest point (`elevation_min`) where it fits the ascent, else a linked hut. Camptocamp's `lift_access` says whether a lift is used; the import doesn't keep it yet.
    - **Name:** the linked hut, else swisstopo's place at that elevation if the description mentions it too (about 10 of 47). swisstopo's alone was wrong: the Lämmerenhorn would get Daubensee, not the Gemmi.
- **Data check filter:** the temporary filter (`src/lib/tours/data-check.ts`) goes once the imports are checked by hand.
- **Search at this size:** near the 2 MB a cache entry may have (ARCHITECTURE "Request flow"), the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory. The database took 439 MB of 1 GB on Neon's free plan in December 2026, most of it travel times; the summaries of the import and weather jobs show it.

## Sources

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are in ARCHITECTURE.md, "Sources".

### For the open items

IDs are those of data.geo.admin.ch and map.geo.admin.ch. "Open use" means [opendata.swiss's terms](https://opendata.swiss/en/terms-of-use#terms_by): free, with credit.

| Data | Source | Access | License / credit | For |
|---|---|---|---|---|
| Wildlife rest zones, outlines | Cantons, on [geodienste.ch](https://www.geodienste.ch/services/wildruhezonen) | Not offered in AG, AI, BS, GE, JU, NE, SH, TG and ZH | Per canton: free use in 13 cantons and Liechtenstein; ask SG, VD, NW and OW | 1 |

### Usable, coverage in Switzerland not checked

- **OpenStreetMap:** via ferratas (`via_ferrata_scale`), hiking grades (`sac_scale`) and the websites of huts and lifts (counts in item 4). ODbL: credit "© OpenStreetMap contributors"; share-alike applies to a published derived database, not to a page that shows results.
- **OpenBeta:** climbing areas and routes, CC0, GraphQL API.
- **Refuges.info:** huts, CC BY-SA, API without a key.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

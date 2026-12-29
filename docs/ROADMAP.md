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

- **Links to huts and lifts, by hand:** open the links of the 100 huts most tours pass and of the lift companies once, as the weekly check only sees whether a page answers. Lifts still without a website (December 2026): Languard (Pontresina), Embd–Schalb, Riddes–Isérables, Crappa (Flumserberg), and Braggio and Landarenca in the Val Calanca.
- **Websites into OpenStreetMap:** add the missing websites of huts, inns and lifts there instead of keeping them by hand; the weekly links run then finds them without a change here.
  - **Huts and inns (December 2026):** of the 2,028 in swissNAMES3D, 953 have no website in OpenStreetMap or at the SAC, 910 of them inns. 607 of the 953 are in OpenStreetMap and only lack the website. Start with those most tours pass; the links run doesn't list them yet. Another 61 inns have a place with a website and another name within 200 m: the same inn renamed, or a neighbor.
  - **Lifts:** the 75 companies in `src/lib/places/lift-companies.ts`. One lift per company is enough where the company has a site of its own, as its other lifts get that site's home page; where the address is a page on a village's or region's site, each lift needs it. Then the company leaves the list. Also correct the addresses there that are gone or lead to another site.
  - **How:** in OpenStreetMap's editor, or with a script over its API (0.6, OAuth 2.0, with a test server). Someone looks at each change before it is sent: edits without that fall under the [Automated Edits code of conduct](https://wiki.openstreetmap.org/wiki/Automated_Edits_code_of_conduct) and need a discussion with the community first. Each address comes from the place's own site, not from Camptocamp, whose license (CC BY-SA) doesn't fit OpenStreetMap's.
- **The walk to the stop:** distances are straight lines, so the next stop used on a day without a connection at the nearest can be across a valley (Finhaut for the climbs at Trient, Lax for those near Ernen, Verdasio for Rasa): about 25 of 387 tours in December 2026, counted before stops more than 200 m higher or lower were left out. Even a stop that counts can be a long walk (Felskinn is 1.7 km from the Britanniahütte). Needs the time of the walk, from a path network, or at least the distance shown.
- **A farther stop that fits better:** only the nearest stop is judged, so a place has none if that one is too far below or above, even if the next would count: Alp Laret has Celerina, Cresta Run (854 m away, 359 m lower), not Chantarella (921 m, 106 m lower). Judging the 8 nearest would give 37 more of 5,974 tours a stop at both ends, 12 of them winter hikes (December 2026, without Camptocamp's). Not a clear win: of the 14 such access points Camptocamp rates, 9 have no public transport. The time of the walk (see above) would tell them apart.
- **Car parks:** for visitors who drive. swisstopo's 862 are mostly those at stations; OpenStreetMap may have those at trailheads.
- **One elevation model:** swisstopo's [swissALTIRegio](https://www.swisstopo.admin.ch/en/height-model-swissaltiregio-20240405) (10 m grid, at least 100 km beyond the border) instead of its older DHM25, wherever an elevation comes from a model. What a source states itself stays.
  - **SAC routes:** the 5 that leave DHM25 abroad get their line and start: Capanna Margherita, Liskamm Ostgipfel, Passo di Val Bona, Pizzo Scalino and Rifugio Bonatti. At 250 passes the model is 0.6 m from swissNAMES3D's elevation in the median, DHM25 2.2 m (December 2026).
  - **Huts abroad:** all get their elevation from it, not from OpenStreetMap, where 100 have none and are left out. Six of those are within 100 m of 10 hikes and rides of SchweizMobil.
  - **Access:** one GeoTIFF of 10 GB; read in parts, the routes need about 825 MB of it.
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

- **OpenStreetMap:** via ferratas (`via_ferrata_scale`) and hiking grades (`sac_scale`). ODbL: credit "© OpenStreetMap contributors"; share-alike applies to a published derived database, not to a page that shows results.
- **OpenBeta:** climbing areas and routes, CC0, GraphQL API.
- **Refuges.info:** huts, CC BY-SA, API without a key.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

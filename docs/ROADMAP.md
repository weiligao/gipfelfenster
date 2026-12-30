# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". A source that isn't used yet stands under "Sources" below until it is.

## Open, in this order

**What waits for what:** the languages touch every page, so changes to the pages come first. The rest can start any time; changes to the database go one after another.

### 1. Four languages

The pages and tour titles are there in all four (ARCHITECTURE "Languages"). French and Italian were written without a native reader.

- **Names of the avalanche regions:** in German on every page; SLF has them in all four (`/caaml/<language>/geojson`, December 2026).
- **Grades:** shown with the SAC's German letters (L, WS, ZS, S) in every language. In French and Italian it writes F, PD, AD, D (December 2026). Open whether to convert them there.

### 2. Favorites

Tours marked as favorites, for visitors signed in with a passkey or Google, like UtoTouren, whose code for accounts and favorites is the start. Decided in December 2026, in this order:

1. **Accounts,** with passkeys first. Needs `AUTH_SECRET` in Vercel before the release. A passkey is bound to `gipfelfenster.vercel.app`: another domain needs new ones, and previews can't sign in.
2. **Favorites:** a star in the list, on the map's card, on a tour's page and among its variants. Favorites that fit come first in the list. One is one route, not all to a summit, and stays until removed; at most 100. A tour put together can't be one at first.
3. **Favorites page:** every favorite whatever the filters say, a row each with the weather, the conditions and the travel time of every day with a forecast. Nothing is sent to the visitor.
4. **Google:** needs an OAuth client set up by the owner.

- **Account:** without a name or an email address, deleted by the user or after two years without use. It would be the first personal data the app stores, so it needs the `privacy-check` skill and new text on the privacy page.
- **Storage:** Redis, as in UtoTouren: accounts expire there by themselves, and every PR's preview copies the production database.
- **Station:** stays in the browser, as now.
- **Which tour:** our ID, with the source's ID and the activity, as a tour that is withdrawn and comes back gets a new ID of ours.
- **Hidden tours, on hold:** leave single routes out of the list, the map and the counts until shown again. First collect examples: if they share a region, a distance or a source, a filter is the better tool.

### 3. More about a tour

- **Weather as a map layer:** precipitation and clouds on the chosen day, morning and afternoon, up to 5 days ahead. MeteoSwiss has no forecast layer on geo.admin.ch (December 2026), so the weather job would draw it from the ICON grid it already downloads (CC BY). Open: where the images are stored and how large they get.
- **The walk to the stop:** distances are straight lines, so a stop can be across a valley or a long walk away (Felskinn is 1.7 km from the Britanniahütte). Show the distance beside a stop more than 500 m away: 39 of 720 tours in a sample on 29 December 2026, 13 of them more than half an hour on foot. The time itself would need a path network (554 MB for Switzerland).
- **Links to huts and lifts, by hand:** open the links of the 100 huts most tours pass and of the lift companies once, as the weekly check only sees whether a page answers. Lifts still without a website (December 2026): Languard (Pontresina), Embd–Schalb, Riddes–Isérables, Crappa (Flumserberg), and Braggio and Landarenca in the Val Calanca.
- **Websites into OpenStreetMap:** add the missing websites of huts, inns and lifts there instead of keeping them by hand; the weekly links run then finds them without a change here.
  - **Huts and inns (December 2026):** of the 2,028 in swissNAMES3D, 953 have no website in OpenStreetMap or at the SAC, 910 of them inns. 607 of the 953 are in OpenStreetMap and only lack the website. Start with those most tours pass; the links run doesn't list them yet. Another 61 inns have a place with a website and another name within 200 m: the same inn renamed, or a neighbor.
  - **Lifts:** the 75 companies in `src/lib/places/lift-companies.ts`. One lift per company is enough where the company has a site of its own, as its other lifts get that site's home page; where the address is a page on a village's or region's site, each lift needs it. Then the company leaves the list. Also correct the addresses there that are gone or lead to another site.
  - **How:** in OpenStreetMap's editor, or with a script over its API (0.6, OAuth 2.0, with a test server). Someone looks at each change before it is sent: edits without that fall under the [Automated Edits code of conduct](https://wiki.openstreetmap.org/wiki/Automated_Edits_code_of_conduct) and need a discussion with the community first. Each address comes from the place's own site, not from Camptocamp, whose license (CC BY-SA) doesn't fit OpenStreetMap's.

### 4. Clean-up

- **Data check filter:** the temporary filter (`src/lib/tours/data-check.ts`) goes once the imports are checked by hand.
- **Search at this size:** near the 2 MB a cache entry may have (ARCHITECTURE "Request flow"), the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory. The database took 634 MB of 1 GB on Neon's free plan on 29 December 2026 (278 MB on the 25th), most of it travel times, which grow with the stops; the summaries of the import and weather jobs show it.

## Sources

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are in ARCHITECTURE.md, "Sources".

### Usable

- **Via ferratas from OpenStreetMap** (`via_ferrata_scale`): 83 places, 67 of them graded; 37 have no waypoint of ours within 1.5 km, 19 of those with a name and a grade (December 2026). First count how many are really via ferratas, not bridges or ladders; under 15 it isn't worth an import. ODbL: credit "© OpenStreetMap contributors"; share-alike applies to a published derived database, not to a page that shows results.

Not planned:

- **Lines from OpenStreetMap's summer trails for winter tours without one** (4,075 of 8,008 ski tours, 427 of 925 snowshoe tours, December 2026): ski routes don't follow those trails, and closures and wildlife zones would be judged by the wrong line. OpenStreetMap's own ski tours (155 relations, 480 ways) aren't compared yet.
- **Hiking grades from OpenStreetMap** (`sac_scale`): they grade about 58,000 stretches of path, not tours.
- **OpenBeta:** 175 climbs in Switzerland, all at one placeholder position (December 2026).
- **Refuges.info:** 82 of its 84 staffed huts in Switzerland are here already (December 2026), and about half the entries have the owner's contact.
- **Stages from Camptocamp's links between routes:** in a sample of 1,251 routes (December 2026) 148 pairs were linked, and only about 5 were stages.
- **Car parks as missing starts:** where the start is known, the OpenStreetMap car park nearest to the target is it in 32 of 101 rock climbs within 2 km and in 24 of 204 other tours (December 2026).
- **A farther stop that fits better, while the walk's time is unknown:** only the nearest stop is judged, so a place has none if that one is too far below or above, even if the next would count: Alp Laret has Celerina, Cresta Run (854 m away, 359 m lower), not Chantarella (921 m, 106 m lower). Judging the 8 nearest would give 37 more of 5,974 tours a stop at both ends, 12 of them winter hikes (December 2026, without Camptocamp's). Not a clear win: of the 14 such access points Camptocamp rates, 9 have no public transport.

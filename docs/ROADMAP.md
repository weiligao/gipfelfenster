# Roadmap

What is still open for Gipfelfenster, in order, and the sources it needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". A source that isn't used yet stands under "Sources" below until it is.

## Open, in this order

**What waits for what:** the languages touch every page, so changes to the pages come first. The rest can start any time; changes to the database go one after another.

### 1. More about a tour

- **The walk to the stop:** the walks along swisstopo's paths are computed (ARCHITECTURE "Walks to the stops"). Next, one change each:
  - **Show it:** distance and climb beside a stop more than 500 m away on foot, on the tour's page and over MCP, no time; the straight line where there is no walk. 341 of 4,369 tours with a stop at both ends (December 2026, without Camptocamp's).
  - **Choose the stop by it:** a stop counts up to 45 minutes on foot, today's rule only where there is no walk; another one replaces the nearest if it saves more than 10. On 1,031 places Camptocamp rates, that is right for 968, today's rule for 965; where Camptocamp's directions name the stop (6 places), it matches all, today's rule none. The Britanniahütte must keep Felskinn, 3.2 km and 106 of these minutes away.
- **Websites into OpenStreetMap:** add the missing websites of huts, inns and lifts there instead of keeping them by hand; the weekly links run then finds them without a change here.
  - **Huts and inns (December 2026):** of the 2,028 in swissNAMES3D, 953 have no website in OpenStreetMap or at the SAC, 910 of them inns. 607 of the 953 are in OpenStreetMap and only lack the website. Start with those most tours pass; the links run doesn't list them yet. Another 61 inns have a place with a website and another name within 200 m: the same inn renamed, or a neighbor.
  - **Lifts:** the 75 companies in `src/lib/places/lift-companies.ts`. One lift per company is enough where the company has a site of its own, as its other lifts get that site's home page; where the address is a page on a village's or region's site, each lift needs it. Then the company leaves the list. Also correct the addresses there that are gone or lead to another site.
  - **How:** in OpenStreetMap's editor, or with a script over its API (0.6, OAuth 2.0, with a test server). Someone looks at each change before it is sent: edits without that fall under the [Automated Edits code of conduct](https://wiki.openstreetmap.org/wiki/Automated_Edits_code_of_conduct) and need a discussion with the community first. Each address comes from the place's own site, not from Camptocamp, whose license (CC BY-SA) doesn't fit OpenStreetMap's.

### 2. Clean-up

- **Search at this size:** near the 2 MB a cache entry may have (ARCHITECTURE "Request flow"), the coarse filters move into Postgres: an indexed query returns compact candidate rows only; travel, ratings and sorting stay in memory. The database took 634 MB of 1 GB on Neon's free plan on 29 December 2026 (278 MB on the 25th), most of it travel times, then for 14 days instead of 5, which grow with the stops; the summaries of the import and weather jobs show it.

## Sources

Checked in December 2026; check terms, limits and endpoints again before building on them. The sources in use are in ARCHITECTURE.md, "Sources".

### Not planned

- **Surface of Camptocamp's hikes from swissTLM3D** (`BELAGSART`, paved or natural): a file of 517 MB, and each line, which a third of the hikes have, would have to be matched to the nearest paths. Worth another look if the walk to the stop reads the same file.
- **Switzerland Tourism's API** (MySwitzerland; key, 1,000 requests a day): its 1,891 hiking, mountain bike, snowshoe and winter hiking entries are all SchweizMobil's and here already (December 2026). It would add a short, mostly promotional description of each in four languages (CC BY-SA 4.0), and a season for half of the hikes.
- **Lines from OpenStreetMap's summer trails for winter tours without one** (4,075 of 8,008 ski tours, 427 of 925 snowshoe tours, December 2026): ski routes don't follow those trails, and closures and wildlife zones would be judged by the wrong line. OpenStreetMap's own ski tours (155 relations, 480 ways) aren't compared yet.
- **Hiking grades from OpenStreetMap** (`sac_scale`): they grade about 58,000 stretches of path, not tours.
- **OpenBeta:** 175 climbs in Switzerland, all at one placeholder position (December 2026).
- **Refuges.info:** 82 of its 84 staffed huts in Switzerland are here already (December 2026), and about half the entries have the owner's contact.
- **Stages from Camptocamp's links between routes:** in a sample of 1,251 routes (December 2026) 148 pairs were linked, and only about 5 were stages.
- **Car parks as missing starts:** where the start is known, the OpenStreetMap car park nearest to the target is it in 32 of 101 rock climbs within 2 km and in 24 of 204 other tours (December 2026).
- **A farther stop that fits better, while the walk's time is unknown:** only the nearest stop is judged, so a place has none if that one is too far below or above, even if the next would count: Alp Laret has Celerina, Cresta Run (854 m away, 359 m lower), not Chantarella (921 m, 106 m lower). Judging the 8 nearest would give 37 more of 5,974 tours a stop at both ends, 12 of them winter hikes (December 2026, without Camptocamp's). Not a clear win: of the 14 such access points Camptocamp rates, 9 have no public transport.

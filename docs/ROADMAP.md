# Roadmap

What comes next for Gipfelfenster: data we could use, data that needs its owner's permission first, and what was ruled out. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". Everything here was checked in December 2026; check terms, limits and endpoints again before building on them.

## Planned

- **Length as an advanced filter**, for every tour type, open by default: the length the source states. Like the other filters, a tour without a length passes only while the filter is open.
- **Length in the list**, with the filter: a column from 1,024 px, where titles keep about 220 px; at 900 px the German table would scroll sideways. On phones with the values below the title. Only for the tour types whose sources state one.
- **Filter for closed tours:** an advanced filter, off by default, that hides tours with a closure without a reported detour (on 1 January 2027, 23 of 416 cycling tours; 93 had any closure), for every tour type that shows closures. Not for firing, which often has breaks to pass in, nor for wildlife zones, which many tours cross on a route that is open there.
- **Journeys with a bike**, for cycling and mountain bike tours: leave out trips that take no bikes, name those that need a reservation or have limited space, and say where the timetable states nothing. The HRDF timetable on opentransportdata.swiss has official codes (`ATTRIBUT`): VN no bikes, VR reservation required, VS reservation at the counter or online, VB limited space; each can cover only part of a trip. The GTFS feed has the same codes in its non-standard column `hints`, and no `bikes_allowed`. About three quarters of the bus entries have none (1 January 2027). PostBus [takes bikes on many lines if there is space](https://www.postauto.ch/de/reisen-und-services/reisehinweise-und-reservationen/reisen-mit-velo) and requires a reservation on many tourist lines from May to October, so no code means "if there is space" there, not "no". Bikes need journeys of their own, and the stored rows are already the largest part of the database (see "Scaling to many origins" in ARCHITECTURE.md).

## Maybe

Open to us, but nothing is decided: each would bring little or needs a closer look first. The most useful first.

| Use case | Source | What it would bring | What speaks against it |
|---|---|---|---|
| Hardest stretch of a hike | OpenStreetMap (`sac_scale`; ODbL) | A note such as "hardest stretch T3": SchweizMobil's "medium" covers T2 and T3, and we show T2. 8 of 32 such hikes have a T3 or T4 stretch | For two in three hikes with a line, less than half of the way is graded. As the missing grade itself it helps few: about 3% of the hikes have none, and most of those have no line |
| Surface of Camptocamp's hikes | swisstopo, swissTLM3D (`BELAGSART`, paved or natural) | The bar that signposted hikes have, for a third of Camptocamp's: the others have no line | Each line has to be matched to the nearest paths. The walks to the stops already read the file |
| Seasons and descriptions of signposted routes | Switzerland Tourism's API (MySwitzerland; key, 1,000 requests a day; CC BY-SA 4.0) | A season for half of the hikes, and a short text in four languages | The texts are mostly promotional. Its 1,891 entries are all SchweizMobil's and here already |
| Usual closing months of passes | OpenStreetMap (`access:conditional`, such as `no @ (Nov-May)`; ODbL) | Furka, Grimsel, Susten, Gotthard, Splügen and others, for days ahead | ASTRA's closures have the passes closed now |
| More cycling routes | OpenStreetMap (`route=bicycle`; ODbL) | On 1 January 2027, 680 regional and local routes in and around Switzerland | Some are Veloland's own; no difficulty or ascent |
| More mountain bike routes | OpenStreetMap (`route=mtb`; ODbL) | On 1 January 2027, about 250 of 508 routes name neither SchweizMobil nor Mountainbikeland | Some may be theirs all the same; 57 of the 508 have a grade |
| Roads closed at short notice | [Traffic information](https://opentransportdata.swiss/en/cookbook/road-traffic-cookbook/traffic-situations/) on opentransportdata.swiss (key; DATEX II) | Accidents and roadworks on the roads of a ride | Current events only; whether it has closed passes and small roads wasn't checked. ASTRA's closures have those on the signposted routes |
| Drinking water and repair stations on a ride | OpenStreetMap (ODbL) | On 1 January 2027, 15,087 water points and 410 repair stations | Water may be turned off in winter |
| Lines for ski tours without one (4,075 of 8,008) | OpenStreetMap's ski tours (155 relations; ODbL) | A line for at most 60: those whose start and target one of them passes | Whether it is the same route has to be checked for each |
| More rock climbs | [OpenBeta](https://openbeta.io) (CC0) | 52 climbs at three crags we don't have | The rest of its 175 in Switzerland are at crags we have (70), boulder problems (41) or in climbing gyms (12) |
| More crags | OpenStreetMap (`sport=climbing`; ODbL) | 862 named places over 1 km from our climbs | Places, not climbs: only 53 have a grade |
| More huts | [Refuges.info](https://www.refuges.info) (CC BY-SA 2.0) | 371 huts and shelters we don't have | Only 46 of them are above 1,500 m, and 82 of its 84 staffed huts are here already. Its field on whom to ask often names a private person with a phone number, so it couldn't be stored |
| More cross-country trails: Valais | Canton of Valais, approved network ([geodata](https://open-data-sitvalais.hub.arcgis.com/datasets/sitvalais::ml-ski-fond/about); CC BY-SA 4.0, credit «Etat du Valais / Staat Wallis»; updated June 2026) | 142 km in 20 places, about 80% of it not near a trail of SchweizMobil's: Lötschental, Val d'Hérens, Val d'Anniviers, Ovronnaz, Liddes, Zeneggen, Törbel and others | A network of 378 pieces, not routes: no names, start, direction or difficulty, only a plan number that leads to the municipality. Goms, the largest area, is missing |
| More cross-country trails: all of Switzerland | OpenStreetMap (`piste:type=nordic`; ODbL) | 2,917 km against SchweizMobil's 1,654, 352 named routes | Few details: of 406 routes, 91 say how they are groomed and 76 how hard they are |
| Lockers and changing rooms at cross-country trails | OpenStreetMap (ODbL) | A note where one is mapped | 23 lockers and 109 changing rooms in all of Switzerland; only 8 trails have a locker within 500 m of an end, some of them at a station |
| More recent reports | [Skitour.fr](https://skitour.fr/api/) (key; reports CC BY-NC-ND 4.0, so links only) | 7 in Switzerland in 14 days | Few, and only of ski tours |

## Needs permission first

Not open data, so nothing is read from these sources until their owner agrees. The most useful first. Commercial tour portals aren't listed.

| Source | What for | Why it can't be used yet | Whom to ask |
|---|---|---|---|
| [Gipfelbuch](https://www.gipfelbuch.ch/verhaeltnisse/uebersicht), conditions reports | Recent reports beside Camptocamp's, for every tour type: 157 in Switzerland in 14 days, against 65 on Camptocamp | Everything is protected: publishing it elsewhere or feeding it into other systems needs [Bergportal's express consent](https://www.gipfelbuch.ch/rechtliches). Camptocamp's API already has their title, date, place and link (`/partner-outings`), but its own docs ask for each site's agreement | Bergportal GmbH, Sarnen ([imprint](https://www.gipfelbuch.ch/impressum)); then [Camptocamp](https://www.camptocamp.org), to read them from its API |
| [SAC route portal](https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/), all but ski and snowshoe tours | Alpine tours, alpine hikes, rock climbs and via ferratas, as we have its ski and snowshoe tours; also its database of climbing restrictions | Only the ski and snowshoe routes are open data, through swisstopo. The rest (more than 7,500 routes in all) is mostly for subscribers, and public use needs the [SAC's written consent](https://www.sac-cas.ch/de/meta/impressum/impressum-web/) | Swiss Alpine Club, Bern ([contact](https://www.sac-cas.ch/de/kontakt/)) |
| Cross-country trails' state: SchweizMobil's trail pages, [Loipen Schweiz](https://www.langlauf.ch) | Open or closed, classic or skating, when it was groomed | Not in SchweizMobil's open data; langlauf.ch needs written consent. Switzerland Tourism's API has no snow or trail reports | SchweizMobil; Loipen Schweiz (`info@loipen-schweiz.ch`); Switzerland Tourism (`opendata@switzerland.com`) |
| [Bergfex](https://www.bergfex.com), snow and trail reports | The same, for most ski areas | [All rights reserved](https://www.bergfex.com/c/agb/) (section 7), data only "by consultation". It documents a JSON feed for its partners, with a block for trails, but no license for others | Bergfex, or the ski areas, which enter the reports themselves |
| [Hikr](https://www.hikr.org) | Recent reports, above all of hikes and alpine tours | The [authors keep the copyright](https://www.hikr.org/post6340.html), and Hikr may only show their reports on its own site. It could agree to links with title and date; texts need each author. The site refuses automated requests (403) | The Hikr team ([about](https://www.hikr.org/about-us.php)) |
| [Skitourenguru](https://www.skitourenguru.com) | Its daily avalanche risk for each ski route, shown as its own value with a link | [Private, non-commercial use only](https://wiki.skitourenguru.com/de/articles/a0017.html); republishing and its API need consent | Skitourenguru GmbH (`info@skitourenguru.com`) |
| [hut-reservation.org](https://www.hut-reservation.org) | Free beds in a tour's huts, for tours of several days | No public interface or terms for third parties found; it is run by the alpine clubs of Switzerland, Germany, Austria and South Tyrol | Swiss Alpine Club, as above |
| [Schweizer Wanderwege](https://www.schweizer-wanderwege.ch/de/wandervorschlaege), hike suggestions | More than 1,500 described hikes, beside Wanderland's signposted ones | [Private, non-commercial use only](https://www.schweizer-wanderwege.ch/de/nutzungsbedingungen); links and quotes are allowed | Schweizer Wanderwege, Bern ([imprint](https://www.schweizer-wanderwege.ch/de/impressum)) |
| [Gulliver](https://www.gulliver.it) | Recent reports, mostly of ski tours: 7 in Switzerland in 14 days | Only with its permission | Gulliver's team, through the site |

## Ruled out

| Use case | Source | Why |
|---|---|---|
| Headwind, risk of ice and steepest climb of a ride | Calculated from MeteoSwiss's forecast and the tour's line | Decided against: nothing more is calculated for rides |
| More rock climbs | [theCrag](https://www.thecrag.com/en/article/api) | Its API needs a signed agreement, is closed to non-commercial apps and by default forbids storing the data |
| More cycling routes | [EuroVelo](https://pro.eurovelo.com/news/2024-10-09_eurovelo-gpx-tracks-go-open-data) (ODbL) | Long-distance routes, in Switzerland along Veloland's |
| More tours of every type | [Outdooractive](https://developers.outdooractive.com/Overview/Guidelines.html) | Commercial: its API needs a paid license |
| Lines for winter tours | OpenStreetMap's summer trails | Ski routes don't follow them, so closures and wildlife zones would be judged by the wrong line |
| Missing starts | OpenStreetMap's car parks | Mostly wrong: where the start is known, the car park nearest to the target, if within 2 km, is it for only about 1 in 3 rock climbs and 1 in 4 other tours |
| Stages of a longer tour | Camptocamp's links between routes | Few routes have one (31 of 360), and a link doesn't say whether it leads to a variant, a neighbor or a part of a longer tour, nor in which order |

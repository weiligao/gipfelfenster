# Roadmap

What could come next for Gipfelfenster: data that needs someone's permission first, and what was looked at and dropped. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap". Everything here was checked in December 2026; check terms, limits and endpoints again before building on them.

## Data to ask for

Not open data, so nothing is read from these sources until their owner agrees. The most useful first. Commercial tour portals aren't listed.

| Source | What for | Why it can't be used yet | Whom to ask |
|---|---|---|---|
| [Gipfelbuch](https://www.gipfelbuch.ch/verhaeltnisse/uebersicht), conditions reports | Recent reports beside Camptocamp's, for every tour type: 157 in Switzerland in 14 days, against 65 on Camptocamp | Everything is protected: publishing it elsewhere or feeding it into other systems needs [Bergportal's express consent](https://www.gipfelbuch.ch/rechtliches). Camptocamp's API already has their title, date, place and link (`/partner-outings`), but its own docs ask for each site's agreement | Bergportal GmbH, Sarnen ([imprint](https://www.gipfelbuch.ch/impressum)); then [Camptocamp](https://www.camptocamp.org), to read them from its API |
| [SAC route portal](https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/), all but ski and snowshoe tours | Alpine tours, alpine hikes, rock climbs and via ferratas, as we have its ski and snowshoe tours; also its database of climbing restrictions | Only the ski and snowshoe routes are open data, through swisstopo. The rest (more than 7,500 routes in all) is mostly for subscribers, and public use needs the [SAC's written consent](https://www.sac-cas.ch/de/meta/impressum/impressum-web/) | Swiss Alpine Club, Bern ([contact](https://www.sac-cas.ch/de/kontakt/)) |
| [Hikr](https://www.hikr.org) | Recent reports, above all of hikes and alpine tours | The [authors keep the copyright](https://www.hikr.org/post6340.html), and Hikr may only show their reports on its own site. It could agree to links with title and date; texts need each author. The site refuses automated requests (403) | The Hikr team ([about](https://www.hikr.org/about-us.php)) |
| [Skitourenguru](https://www.skitourenguru.com) | Its daily avalanche risk for each ski route, shown as its own value with a link | [Private, non-commercial use only](https://wiki.skitourenguru.com/de/articles/a0017.html); republishing and its API need consent | Skitourenguru GmbH (`info@skitourenguru.com`) |
| [hut-reservation.org](https://www.hut-reservation.org) | Free beds in a tour's huts, for tours of several days | No public interface or terms for third parties found; it is run by the alpine clubs of Switzerland, Germany, Austria and South Tyrol | Swiss Alpine Club, as above |
| [Schweizer Wanderwege](https://www.schweizer-wanderwege.ch/de/wandervorschlaege), hike suggestions | More than 1,500 described hikes, beside Wanderland's signposted ones | [Private, non-commercial use only](https://www.schweizer-wanderwege.ch/de/nutzungsbedingungen); links and quotes are allowed | Schweizer Wanderwege, Bern ([imprint](https://www.schweizer-wanderwege.ch/de/impressum)) |

## Not planned

| Use case | Source | Why not |
|---|---|---|
| More recent reports | [Skitour.fr](https://skitour.fr/api/) (API with a key; reports CC BY-NC-ND 4.0) and [Gulliver](https://www.gulliver.it) (only with permission) | 7 reports each in Switzerland in 14 days |
| More rock climbs | [OpenBeta](https://openbeta.io) | Only 175 climbs in Switzerland: 122 at sport crags, of which 70 are at crags we have, 41 boulder problems, and 12 in two climbing gyms |
| More rock climbs | OpenStreetMap (`sport=climbing`) | It has places, not climbs: 862 named ones are over 1 km from ours, but only 53 of them have a grade |
| More rock climbs | [theCrag](https://www.thecrag.com/en/article/api) | Its API needs a signed agreement, is closed to non-commercial apps and by default forbids storing the data; how much it has in Switzerland wasn't checked |
| More tours of every type | [Outdooractive](https://developers.outdooractive.com/Overview/Guidelines.html) | Commercial: its API needs a paid license |
| More huts | [Refuges.info](https://www.refuges.info) | 82 of its 84 staffed huts in Switzerland are here already. Of the 371 huts and shelters we don't have, only 46 are above 1,500 m |
| Lines for winter tours without one (4,075 of 8,008 ski tours, 427 of 925 snowshoe tours) | OpenStreetMap | Ski routes don't follow its summer trails, so closures and wildlife zones would be judged by the wrong line. Its 155 ski tours pass both start and target of at most 60 of ours without a line |
| Grades of hikes | OpenStreetMap (`sac_scale`) | Only about 3% of the hikes have no grade, and most of those have no line to find their paths by. Where there is a line, two in three hikes have a grade there for less than half of their way |
| Surface of Camptocamp's hikes | swisstopo, swissTLM3D (`BELAGSART`, paved or natural) | Only a third of the hikes have a line, and each would have to be matched to the nearest paths. The walks to the stops already read the file |
| Descriptions and seasons of signposted routes | Switzerland Tourism's API (MySwitzerland; key, 1,000 requests a day; CC BY-SA 4.0) | Its 1,891 entries are all SchweizMobil's and here already. It would add a short, mostly promotional text in four languages, and a season for half of the hikes |
| Stages of a longer tour | Camptocamp's links between routes | Few routes have one (31 of 360), and a link doesn't say whether it leads to a variant, a neighbor or a part of a longer tour, nor in which order |
| Missing starts | OpenStreetMap's car parks | Where the start is known, the car park nearest to the target, if within 2 km, is it for only about 1 in 3 rock climbs and 1 in 4 other tours |

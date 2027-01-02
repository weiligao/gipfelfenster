<p align="center">
  <img src="public/logo.svg" alt="Gipfelfenster" width="96" height="96">
</p>
<h1 align="center">Gipfelfenster</h1>

<p align="center">
  <a href="https://github.com/weiligao/gipfelfenster/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/weiligao/gipfelfenster/release.yml?branch=main&label=CI" alt="CI and release status of main"></a>
  <a href="https://github.com/weiligao/gipfelfenster/releases/latest"><img src="https://img.shields.io/github/v/release/weiligao/gipfelfenster?label=Release" alt="Latest release"></a>
</p>

**You set the limits, Gipfelfenster finds the tour.** Date, difficulty, travel time by public transport, weather and snow: Gipfelfenster finds the Swiss mountain tours that fit your day (hikes, alpine tours, via ferratas, rock climbs, ski and snowshoe tours, winter hikes, cross-country trails, ice climbs, cycling and mountain bike tours), with a source for every value. At [gipfelfenster.vercel.app](https://gipfelfenster.vercel.app).

The ratings are hints to narrow down tours, not a statement that a tour is safe. Check the current conditions yourself and decide on site.

<!-- GitHub shows a player only for the bare address, and can't choose a video by the screen's width. -->
<!-- markdownlint-disable MD033 MD034 -->
<div align="center">

https://github.com/user-attachments/assets/8e5ba759-ae63-44e6-984d-fa91307b7848

<details>
<summary>Phone version</summary>

https://github.com/user-attachments/assets/c8d33126-af48-48b2-8f92-d4302d5ec470

</details>
</div>
<!-- markdownlint-enable MD033 MD034 -->

## Features

### Your constraints

- **Day and tour type:** up to 4 days ahead; hikes, alpine tours, via ferratas, rock climbs, ski and snowshoe tours, winter hikes, cross-country trails, ice climbs, cycling tours, mountain bike tours
- **Difficulty** on each tour type's scale (the SAC ski, snowshoe, hiking and alpine scales, K for via ferratas, French for rock, WI for ice, STS for mountain bikes, SchweizMobil's levels for cross-country trails and cycling tours; winter hikes have none), round trip or traverse, elevation gain and, for signposted routes, length, with or without tours that miss a value
- **Travel time** by public transport there and back, from Zürich HB or the station you choose
- **Weather and conditions:** a minimum rating, good by default, fair or any
- **Recent reports:** optionally only tours with a report on Camptocamp in the last 14 days
- **Closures:** tours closed without a reported detour are left out unless you ask for them

Every filter but the day is remembered in your browser; the search itself lives in the URL, so a link shows the same tours.

### What you get

- **The tours that fit,** sortable by every column, 20 at a time, or all of them on swisstopo's map with each route
- **Travel time per tour,** with the shortest journey there and back and how many slower connections arrive earlier or leave later, for tours by bike only on connections that take one; how long the tour takes is yours to judge
- **Weather** (thunderstorm, precipitation, gusts, wind chill, heat, fog) and **conditions** (snow depth, avalanche danger, wet ground, ice days in a row), each rated good, fair or poor by the tour type's limits, from the MeteoSwiss forecast at the start and the waypoints, up to about 5 days ahead, and SLF's avalanche bulletin for today and tomorrow, with the values and links to their sources for each waypoint
- **Measured snow depth** at the SLF and MeteoSwiss stations near the route (within 5 km and 300 m of elevation) on ski and snowshoe tours, winter hikes and cross-country trails; shown, not rated
- **Trail closures** on the route of winter and summer hikes, climbs, alpine, cycling and mountain bike tours, with reason, dates and whether there is a detour; shown, not rated
- **Military firing** in the danger zones a tour leads through, with the day's times and the notice; shown, not rated
- **Wildlife rest zones and game reserves** a ski or snowshoe tour, winter hike or cross-country trail leads through, with their rule and season; shown, not rated
- **Links to huts, inns and lifts** on the way: their own website, the SAC's page or the lift company's website
- **Reports** from Camptocamp, the recent ones or the last: the day, the reported difficulty and the reporter's rating of the conditions, linked to the report
- **Tour search for AI assistants:** a public [MCP](https://modelcontextprotocol.io) endpoint with the same search and values, and the sources and licenses in every answer; [how to connect one](https://gipfelfenster.vercel.app/mcp)
- **A page that explains** how the travel time and the ratings are calculated

What comes next is in the [roadmap](docs/ROADMAP.md).

## Data sources

- **Tours:** [Camptocamp](https://www.camptocamp.org) routes, CC BY-SA 3.0; ASTRA [Mountainbikeland Schweiz](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/d4f1ebde-f999-4c56-b4a5-7ec8720a4052), [Wanderland Schweiz](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/95638869-ef86-4e95-ae60-20e84e8dca8c) and [Veloland Schweiz](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/16d16fa3-a416-4e8b-99fc-69c7267f134d), signposted mountain bike, hiking and cycling routes, and its [signposted snowshoe trails](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/90eafb62-2eb1-4739-a42e-8c5c68f8cd8b) and [winter hiking trails](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/474c22a1-ad98-4c65-a9b5-b64ae64c3a97), open government data; [SchweizMobil](https://schweizmobil.info/de/geodaten), cross-country trails, open use; [swisstopo](https://www.swisstopo.admin.ch) with the SAC, ski and snowshoe routes and the elevation model swissALTIRegio, and its via ferratas (swissTLM3D), open government data; grades of via ferratas also © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL 1.0
- **Timetable and stops:** [opentransportdata.swiss](https://opentransportdata.swiss) GTFS
- **Weather and forecast snow depth:** [MeteoSwiss](https://www.meteoswiss.admin.ch) models ICON-CH1 and ICON-CH2, open data, CC BY 4.0
- **Points for the local forecast:** [MeteoSwiss](https://www.meteoswiss.admin.ch) open data, list of local forecast points, CC BY 4.0
- **Map:** [swisstopo](https://www.swisstopo.admin.ch) national map, open government data
- **Localities for the local forecast:** [swisstopo](https://www.swisstopo.admin.ch), Amtliches Ortschaftenverzeichnis
- **Avalanche danger and measured snow depth:** [SLF](https://www.slf.ch) avalanche bulletin and measurement API, CC BY 4.0; measured snow depth also from [MeteoSwiss](https://www.meteoswiss.admin.ch) stations, open data, CC BY 4.0
- **Trail closures:** ASTRA and the cantons, closures on [hiking trails](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/b440815a-07e5-48db-959d-cb2ca4458f3a), [cycling routes](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/c1293eab-eeb0-45a5-b79f-0909129c7e5a) and [mountain bike routes](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/fa5f0dfb-162f-4b83-828c-7b880ad5e972), open government data
- **Firing notices:** [Swiss Armed Forces](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/49b2cd7e-8513-4c8f-b3e6-ca8cd922b1cc), danger zones and firing times, open government data
- **Wildlife rest zones and game reserves:** Federal Office for the Environment (FOEN) and the cantons, [rest zones](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/4a0c8bc7-89d1-484e-a34a-454a31267c41) and [federal game reserves](https://www.geocat.ch/geonetwork/srv/eng/catalog.search#/metadata/35f25047-ea29-4422-9497-3dac46e00eb9)
- **Huts beyond the border:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL 1.0
- **Websites of huts, inns and lifts:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL 1.0; [Camptocamp](https://www.camptocamp.org), CC BY-SA 3.0; [swisstopo](https://www.swisstopo.admin.ch) with the SAC (the SAC's hut pages), open government data; for lifts also [opentransportdata.swiss](https://opentransportdata.swiss) and the Federal Office of Transport
- **Recent reports:** [Camptocamp](https://www.camptocamp.org) outings, CC BY-NC-ND 3.0, shown and linked only

Details, access and limits are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#sources).

## Development

Requires Node.js 26 (see `.nvmrc`).

```bash
npm install
npm run dev:sample   # http://localhost:3000, with sample tours
```

Everything else (environment, all npm scripts, tests, code style, the PR process) is in [CONTRIBUTING.md](CONTRIBUTING.md).

[release-please](https://github.com/googleapis/release-please) makes releases and the changelog from the PR titles; production deploys when the owner approves a release's deployment.

## Documentation

Every document with its topics. A change that touches a topic updates that document in the same pull request; the others needn't be read for it.

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, design, request flow, background jobs, data storage, data sources, ratings, travel times and grades
- [docs/GLOSSARY.md](docs/GLOSSARY.md): one name per thing, in each language and in the code
- [docs/ROADMAP.md](docs/ROADMAP.md): what comes next, and the sources it needs
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, pull requests
- [SECURITY.md](SECURITY.md): reporting a vulnerability, and what is reachable from outside
- [AGENTS.md](AGENTS.md): rules for coding agents; [CLAUDE.md](CLAUDE.md) adds what is special in Claude Code, `.claude/skills/` the steps for recurring tasks
- **On the website:** the privacy page (data collected, stored or sent), the legal page (sources and licenses), the calculations page (ratings and formulas) and the MCP page (tools of the MCP endpoint)

## License

Code: [MIT](LICENSE). The font Atkinson Hyperlegible Next: [SIL Open Font License 1.1](src/app/fonts/OFL.txt). Data from the sources above is under their own licenses.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).

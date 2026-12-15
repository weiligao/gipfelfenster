<p align="center">
  <img src="public/logo.svg" alt="Gipfelfenster" width="96" height="96">
</p>
<h1 align="center">Gipfelfenster</h1>

<p align="center">
  <a href="https://github.com/weiligao/gipfelfenster/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/weiligao/gipfelfenster/release.yml?branch=main&label=CI" alt="CI and release status of main"></a>
  <a href="https://github.com/weiligao/gipfelfenster/releases/latest"><img src="https://img.shields.io/github/v/release/weiligao/gipfelfenster?label=Release" alt="Latest release"></a>
</p>

**You set the constraints, Gipfelfenster finds the tour.** Date, difficulty, travel time by public transport, weather and snow: Gipfelfenster finds the Swiss ski and snowshoe tours that fit your day, with a source for every value. At [gipfelfenster.vercel.app](https://gipfelfenster.vercel.app).

The ratings are hints to narrow down tours, not a statement that a tour is safe. Check the current conditions yourself and decide on site.

## Features

### Your constraints

- Date, up to 14 days ahead, and activity: ski or snowshoe tours
- Difficulty on the SAC scales, round trip or traverse, and elevation gain, with or without tours that miss a value
- Maximum travel time by public transport from Zürich HB, there and back
- Minimum weather and conditions rating: good by default, fair or any

### What you get

- The tours that fit, sortable by every column, 20 at a time
- Travel time per tour with the shortest journey there and back, and how many slower connections arrive earlier or leave later; how long the tour takes is yours to judge
- Weather (thunderstorm, precipitation, gusts, cold and fog) and conditions (snow depth) rated good, fair or poor from the MeteoSwiss forecast at the start, the passes, the huts and the summit, up to about 5 days ahead, with the values and links to MeteoSwiss's local forecast for each waypoint
- A page per tour and day, to share: the journeys, the ratings and the values at each waypoint, with links to SBB, MeteoSwiss and Camptocamp
- A page that explains how the travel time and the ratings are calculated

What comes next is in the [roadmap](docs/ROADMAP.md).

## Data sources

- **Tours:** [Camptocamp](https://www.camptocamp.org) routes, CC BY-SA 3.0
- **Timetable and stops:** [opentransportdata.swiss](https://opentransportdata.swiss) GTFS
- **Weather and snow depth:** MeteoSwiss models ICON-CH1 and ICON-CH2 via [Open-Meteo](https://open-meteo.com), CC BY 4.0
- **Points for the local forecast:** [MeteoSwiss](https://www.meteoswiss.admin.ch) open data, list of local forecast points, CC BY 4.0
- **Localities for the local forecast:** [swisstopo](https://www.swisstopo.admin.ch), Amtliches Ortschaftenverzeichnis

Details, access and limits are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#data-sources).

## Development

Requires Node.js 26 (see `.nvmrc`).

```bash
npm install
npm run dev:sample   # http://localhost:3000, with sample tours
```

Everything else a developer needs (environment, all npm scripts, tests, code style, the PR process) is in [CONTRIBUTING.md](CONTRIBUTING.md).

Releases and the changelog are made by [release-please](https://github.com/googleapis/release-please) from Conventional Commit PR titles; production deploys when a release is created.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, request flow, background jobs, data storage, data sources, ratings, travel times and grades
- [docs/ROADMAP.md](docs/ROADMAP.md): what is done, what comes next, and the sources it needs
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, pull requests
- [AGENTS.md](AGENTS.md): guidance for coding agents

## License

Code: [MIT](LICENSE). Data from the sources above is under their own licenses.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on reporting bugs, suggesting features, and submitting pull requests.

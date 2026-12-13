<h1 align="center">Gipfelfenster</h1>

<p align="center">
  <a href="https://github.com/weiligao/gipfelfenster/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/weiligao/gipfelfenster/release.yml?branch=main&label=CI" alt="CI and release status of main"></a>
  <a href="https://github.com/weiligao/gipfelfenster/releases/latest"><img src="https://img.shields.io/github/v/release/weiligao/gipfelfenster?label=Release" alt="Latest release"></a>
</p>

Finds mountain tours that fit your day. You give a date, your home station and your limits; Gipfelfenster suggests tours you can reach by public transport, with a timeline (arrival, summit, last train home), the weather at elevation at the time you're there, snow and avalanche danger, and a source link for every value. It will run at [gipfelfenster.vercel.app](https://gipfelfenster.vercel.app) from the first release on.

Winter first: ski and snowshoe tours in Switzerland. Hiking, high tours and via ferratas follow in summer, climbing after that.

Gipfelfenster makes suggestions, not safety assessments. Always check the avalanche bulletin, weather and conditions yourself.

## Features

Being built in increments ([docs/ROADMAP.md](docs/ROADMAP.md)):

1. Ski and snowshoe tours that fit my day: grade, elevation gain and duration filters, with a Camptocamp link
2. Can I get there and back by train? Timeline and last train home
3. Ranked by weather at elevation
4. Avalanche danger on my route
5. Current conditions from recent outings and stations
6. On the map

## Development

Requires Node.js 26 (see `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:3000
```

Everything else a developer needs (environment, all npm scripts, tests, code style, the PR process) is in [CONTRIBUTING.md](CONTRIBUTING.md).

Releases and the changelog are made by [release-please](https://github.com/googleapis/release-please) from Conventional Commit PR titles; production deploys when a release is created.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, request flow, background jobs, data storage, external sources, API endpoints, environment variables, and how durations, grades and go/no-go criteria work
- [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md): data sources, access and licences
- [docs/ROADMAP.md](docs/ROADMAP.md): decisions and increments
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, pull requests
- [AGENTS.md](AGENTS.md): guidance for coding agents

## Data and credits

Tour data © [Camptocamp.org](https://www.camptocamp.org) contributors (CC BY-SA). Timetable data from [opentransportdata.swiss](https://opentransportdata.swiss). Weather: MeteoSwiss models via [Open-Meteo](https://open-meteo.com). Avalanche bulletin and snow data: [WSL Institute for Snow and Avalanche Research SLF](https://www.slf.ch). Maps © [swisstopo](https://www.swisstopo.admin.ch). Details in [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md).

## License

Code: [MIT](LICENSE). Data from the sources above is under their own licences.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on reporting bugs, suggesting features, and submitting pull requests.

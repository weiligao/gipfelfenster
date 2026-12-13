<p align="center">
  <img src="public/logo.svg" alt="Gipfelfenster" width="96" height="96">
</p>
<h1 align="center">Gipfelfenster</h1>

<p align="center">
  <a href="https://github.com/weiligao/gipfelfenster/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/weiligao/gipfelfenster/release.yml?branch=main&label=CI" alt="CI and release status of main"></a>
  <a href="https://github.com/weiligao/gipfelfenster/releases/latest"><img src="https://img.shields.io/github/v/release/weiligao/gipfelfenster?label=Release" alt="Latest release"></a>
</p>

**You set the constraints, Gipfelfenster finds the tour.** Date, difficulty, travel time by public transport, the avalanche danger and wind you accept: Gipfelfenster finds the Swiss mountain tours that fit your day, with a source for every value. At [gipfelfenster.vercel.app](https://gipfelfenster.vercel.app) from the first release on.

Gipfelfenster makes suggestions, not safety assessments. Always check the avalanche bulletin, weather and conditions yourself.

## Features

In development: the first release lists ski and snowshoe tours with the filters for difficulty, elevation gain and duration.

### Your constraints

- Date and activity: ski or snowshoe tours now; hiking, high tours, via ferratas and climbing later
- Difficulty on the SAC scales, elevation gain and duration, including or excluding tours whose duration is unknown
- Maximum travel time by public transport from Zürich HB (your own home station later), there and back
- Your own limits for avalanche danger, wind, precipitation and snow

### What you get

- The tours that fit the day, ranked by the margin they leave to your limits; the ones that don't, counted with the reason
- A timeline per tour: arrival at the start, summit, back at the stop, last train home, with links to the SBB timetable
- Weather at elevation for the hour you're there, avalanche danger at the route's elevation and aspect, and recent conditions
- A swisstopo map, with the list as its accessible equivalent

### Sources

- Every value links to its source, with its age, and calculated values say so
- Durations with Munter's formula; grades on the SAC ski and snowshoe scales, with the original grade kept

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
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, pull requests
- [AGENTS.md](AGENTS.md): guidance for coding agents

## Data and credits

Tour data © [Camptocamp.org](https://www.camptocamp.org) contributors (CC BY-SA). Timetable data from [opentransportdata.swiss](https://opentransportdata.swiss). Weather: MeteoSwiss models via [Open-Meteo](https://open-meteo.com). Avalanche bulletin and snow data: [WSL Institute for Snow and Avalanche Research SLF](https://www.slf.ch). Maps © [swisstopo](https://www.swisstopo.admin.ch). Details in [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md).

## License

Code: [MIT](LICENSE). Data from the sources above is under their own licences.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on reporting bugs, suggesting features, and submitting pull requests.

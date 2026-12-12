# Gipfelfenster

Finds mountain tours that fit your day. You give a date, your home station and your limits; Gipfelfenster suggests tours you can reach by public transport, with a timeline (arrival, summit, last train home), the weather at elevation at the time you're there, snow and avalanche danger, and a source link for every value.

Winter first: ski and snowshoe tours in Switzerland. Hiking, high tours and via ferratas follow in summer, climbing after that.

> **Status:** project setup. The tour search is being built in increments; see [docs/ROADMAP.md](docs/ROADMAP.md).

Gipfelfenster makes suggestions, not safety assessments. Always check the avalanche bulletin, weather and conditions yourself.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, data model, timeline, go/no-go criteria
- [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md): data sources, access and licences
- [docs/ROADMAP.md](docs/ROADMAP.md): decisions and increments
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, pull requests
- [AGENTS.md](AGENTS.md): guidance for coding agents

## Data and credits

Tour data © [Camptocamp.org](https://www.camptocamp.org) contributors (CC BY-SA). Timetable data from [opentransportdata.swiss](https://opentransportdata.swiss). Weather: MeteoSwiss models via [Open-Meteo](https://open-meteo.com). Avalanche bulletin and snow data: [WSL Institute for Snow and Avalanche Research SLF](https://www.slf.ch). Maps © [swisstopo](https://www.swisstopo.admin.ch). Details in [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md).

## License

Code: [MIT](LICENSE). Data from the sources above is under their own licences.

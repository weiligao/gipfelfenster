# Data sources

Facts checked on 12 December 2026. Check terms, limits and endpoints again before building the increment that uses a source.

## Overview

| Data | Source | Access | Licence / credit | Increment |
|---|---|---|---|---|
| Routes, grades, access points | Camptocamp API v6 | Free, no key | Routes and waypoints CC BY-SA 3.0 | 1 |
| Stops | opentransportdata.swiss GTFS (`stops.txt`) | Free, no key (dataset permalink) | Credit opentransportdata.swiss | 1 |
| Travel times | opentransportdata.swiss GTFS, computed with a connection scan (see ARCHITECTURE.md, "Travel times") | Free, no key (dataset permalink) | Credit opentransportdata.swiss | 2 |
| Live connections | opentransportdata.swiss OJP 2.0 | API key, rate-limited | Credit | 2 |
| Weather at elevation | Open-Meteo (MeteoSwiss ICON-CH1/CH2, ECMWF) | Free for non-commercial use, about 10,000 locations/day | Credit MeteoSwiss / Open-Meteo | 3 |
| Avalanche bulletin | SLF CAAML API | Open | Credit SLF | 4 |
| Localities | swisstopo, Amtliches Ortschaftenverzeichnis mit PLZ (WGS84 CSV) | Free OGD | Credit swisstopo | 3 |
| Local forecast pages | MeteoSwiss (linked, not read) | Linking | Credit MeteoSwiss | 3 |
| Elevation, slope, aspect | swisstopo swissALTI3D | Free OGD | Credit swisstopo | 3, 4 |
| Route lines | Camptocamp `geom_detail` (where it exists) | Free, no key | CC BY-SA 3.0 | 4 |
| Measured snow | SLF IMIS and manual stations (measurement API), MeteoSwiss SwissMetNet | SLF live data: registration | Credit SLF / MeteoSwiss | 5 |
| Conditions | Camptocamp outings | Free | CC BY-NC-ND 3.0: show and link only | 5 |
| Snow cover (optional) | Copernicus Sentinel-2 | Free | Credit Copernicus | 5 |
| Disruptions | opentransportdata.swiss SIRI-SX | API key | Credit opentransportdata.swiss | 6 |
| Hiking routes | Camptocamp; swisstopo swissTLM3D hiking network; OSM | Free | CC BY-SA 3.0; credit swisstopo; ODbL | 7 |
| Base map, overlays | swisstopo (geo.admin.ch) WMTS, slope > 30° | Free OGD | Credit swisstopo | 8 |
| Roads, parking | OSM (self-hosted routing or openrouteservice) | Free | ODbL | Later: car travel |
| Wildlife rest zones | BAFU Wildruhezonen und Wildschutzgebiete (geo.admin) | Free OGD | Credit BAFU | Later |

## Camptocamp

API: `https://api.camptocamp.org`. Area 14067 is Switzerland.

- Routes in Switzerland (December 2026; one route can have several activities): ski tours 5,048, hiking 2,462, mountain climbing 856, high tours (`snow_ice_mixed`) 792, snowshoe 541, via ferrata 63.
- No duration in hours. `durations` is the list of possible lengths in days (`"1"` … `"10"`, `"10+"`); a route without `"1"` (and a non-empty list) is a multi-day tour.
- `calculated_duration` is **in days** (hours ÷ 24), computed by Camptocamp when a route is saved ([`calculate_route_duration` in v6_api](https://github.com/c2corg/v6_api/blob/master/c2corg_api/__init__.py)): DIN 33466 (larger of horizontal and vertical time plus half the smaller) with speeds per activity (ski tours 5 km/h, 300 m/h up, 1,500 m/h down; snowshoe 4.5 km/h, 250 m/h up, 400 m/h down), the minimum over the route's activities, a missing `height_diff_down` taken as equal to `height_diff_up`, and NULL outside 0.5–18 h. Only routes saved since the feature was added have it (14 of 75 sampled Swiss ski and snowshoe routes), so Gipfelfenster calculates its own durations (see ARCHITECTURE.md) and doesn't use it.
- Geometries are GeoJSON strings in Web Mercator (EPSG:3857).
- `route_types`: `return_same_way`, `loop`, `loop_hut`, `traverse`, `raid`, `expedition` (several possible). In the sample, 13 of 75 are traverses; 5 of those have a single access point because the other end is a hut or bivouac.
- In a sample of 75 Swiss ski and snowshoe routes (December 2026): 64 have an access waypoint, 72 have `height_diff_up`. Ski tours: 88 % have `labande_global_rating` (French alpine scale, shown on the SAC ski scale); snowshoe tours: 94 % have `snowshoe_rating` (R1–R5, shown as WT1–WT5).
- Useful route fields: `height_diff_up`, `height_diff_down`, `height_diff_access`, `route_length` (often null), `elevation_min`, `elevation_max`, `orientations`, `route_types`, `glacier_gear`, `lift_access`, ratings (`ski_rating`, `labande_ski_rating`, `labande_global_rating`, `snowshoe_rating`, `hiking_rating`, `via_ferrata_rating`, `global_rating`, …), `geometry.geom` (point), `geometry.geom_detail` (line, often null), `associations.waypoints` (`waypoint_type`: access, summit, hut, …), `recent_outings`.
- `public_transportation_rating` is "unknown service" on every route sampled, so the stop has to be derived from the access point.
- Outings: `/outings?r=<route_id>`, with `date_start`, `condition_rating`, and free-text conditions in `locales[].conditions`. They contain author names: anonymise fixtures.

## Public transport (opentransportdata.swiss)

The official open data platform for Swiss public transport, run by SBB (SKI+ team) for the Federal Office of Transport. It covers all operators, including PostBus and the cable cars in the official timetable. Registration gives an API key; check terms, limits and costs on the platform.

- Timetable as files: GTFS (used for stops and travel times), HRDF, NeTEx. The GTFS feed is published per timetable year (`timetable-<year>-gtfs2020`) and updated during the year; next year's appears in autumn. The December 2026 feed: `stop_times.txt` 1.6 GB, `trips.txt` 170 MB, `transfers.txt` (minimum change times between stops) 150 MB, `frequencies.txt` for a few lifts and shuttles.
- APIs: OJP 2.0 (trip planning, XML), GTFS-RT and SIRI (real time).
- SBB's own APIs (Swiss Mobility API, developer portal) are business offers with a contract and are not needed. transport.opendata.ch is an unofficial community API: fine for experiments, not a basis.

## Weather (Open-Meteo, MeteoSwiss models)

| Forecast for | Model | Grid | Time step |
|---|---|---|---|
| About the next 1.5 days | ICON-CH1 | about 1 km | hourly |
| Up to about 5 days | ICON-CH2 | about 2 km | hourly |
| Up to about 10–15 days | ECMWF and other global models | about 9–25 km | 1–3 hours, marked "uncertain" |

Gipfelfenster uses `models=meteoswiss_icon_seamless` (ICON-CH1, then ICON-CH2) and no global model yet, so it has no forecast after about day 5. The weather pipeline asks twice a day for every distinct weather point (at most 4,500 a run, see ARCHITECTURE.md); the free tier allows 600 points a minute, 5,000 an hour and 10,000 a day, for non-commercial use. Credit: "Weather data by Open-Meteo.com" (CC BY 4.0) and MeteoSwiss as the model's source.

Temperature can be corrected to a given elevation; summit wind is taken from the pressure level near the summit (700 hPa ≈ 3,000 m, 600 hPa ≈ 4,200 m) because the model grid smooths summits. Check whether ensemble forecasts (probabilities) are available for ICON-CH. If the free limit is not enough later, MeteoSwiss publishes the ICON-CH model fields as open data (GRIB, STAC) for processing in GitHub Actions.

The weather details link MeteoSwiss's local forecast for the tour's start: `meteoschweiz.admin.ch/lokalprognose/<locality>/<postcode>.html` (`meteoswiss.admin.ch/local-forecasts/…` in English). The locality is the nearest one in swisstopo's directory (downloaded by the Camptocamp import from data.geo.admin.ch); the import checks that the page exists, since MeteoSwiss spells a few localities its own way.

## Snow and avalanches (SLF)

| Data | Endpoint | Notes |
|---|---|---|
| Avalanche bulletin: danger level per warning region, elevation limit, aspects, avalanche problems, snowpack and weather text | `https://aws.slf.ch/api/bulletin/caaml` (products under `/api/bulletin/document/`) | Winter: evening issue and morning update; check the publication times |
| IMIS stations (about 190, mostly 2,000–3,000 m): snow depth, simulated new snow (SNOWPACK), air and surface temperature, wind; every 30 minutes, unchecked | `https://measurement-api.slf.ch` | Live data needs registration (SLF data service); older than 7 days as file download or on EnviDat |
| Manual observer stations: measured new snow and snow depth, daily around 07:00 | Same | |
| Snow maps (new snow, snow depth, relative snow depth, snow profiles) | slf.ch | Viewer only: link, don't embed |

## Map (swisstopo)

Base maps and layers from geo.admin.ch as free open government data, with the credit "© swisstopo". Overlays used: slopes over 30°, wildlife rest areas (BAFU), hiking trail network. swissALTI3D (the 2 m elevation model) gives the elevation of weather points and the slope and aspect along a route line. Links: map.geo.admin.ch with `center` and `z`.

## OpenStreetMap

ODbL: credit "© OpenStreetMap contributors". Share-alike applies to a published derived database, not to a page that shows results. Used for hiking routes (increment 7, merged with Camptocamp and swissTLM3D at leg level), via ferratas (`via_ferrata`), and later roads and parking for car travel. Not used to fill missing winter route lines: ski routes don't follow summer trails.

## Later

- SchweizMobil routes (check the licence).
- hikr, Gipfelbuch: only with permission.
- SAC ski and snowshoe route layer, hut availability (hut-reservation.org) and the SAC Tourenportal: no public API; only through SAC, last on the roadmap.

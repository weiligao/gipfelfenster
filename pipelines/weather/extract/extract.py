"""
Reads MeteoSwiss's ICON-CH1 and ICON-CH2 forecast (open data, GRIB2) at the weather places and
for the weather maps.

    python extract.py input.json forecast.ndjson maps.bin

Run by .github/workflows/weather.yml between the two npm steps of the weather run (see
docs/ARCHITECTURE.md, "Weather"). `input.json` has the `places`, a list of {"lat", "lon",
"elevationM"}, and the `map` to fill (`MAP_GRID` in src/lib/weather/maps.ts). `forecast.ndjson` has one line per place, in the same order, with each hour's raw values at
the place's grid cell; the lightning potential (LPI) is the highest of the cells within 5 km.
`maps.bin` has a line of JSON, {"hours": ["2026-12-19T07:00Z", …], "pictures": [["CLCT", 7],
…]}, and then for each picture, a variable in one of these hours, its float32 values
(little-endian, rows from the north, NaN where missing). As at the places, TOT_PREC and SNOW_GSP
are the amount of the hour before, and LPI is the highest within 5 km. Everything derived from
them (units, elevation, wind chill, weather code, half days) happens in TypeScript
(src/lib/sources/meteoswiss/), where it is tested.

Each hour comes from the latest run that covers it: ICON-CH1 (about 1 km, 33 hours) where it
reaches, then ICON-CH2 (about 2 km, 5 days). Hours from midnight today on, Swiss time, so
the fresh snow of the 24 hours before tomorrow's earliest window is known; MeteoSwiss keeps
files for 24 hours only. Only the control run is read, not the ensemble.
"""

import concurrent.futures
import json
import sys
import time
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import eccodes
import numpy as np
from scipy.ndimage import maximum_filter
from scipy.spatial import cKDTree

STAC = "https://data.geo.admin.ch/api/stac/v1"
COLLECTION = "ch.meteoschweiz.ogd-forecasting-icon-{}"
MODELS = ("ch1", "ch2")
LAST_STEP = {"ch1": 33, "ch2": 120}
INSTANT = ("T_2M", "TD_2M", "U_10M", "V_10M", "VMAX_10M", "H_SNOW", "LPI", "VIS", "CLCT")
# Accumulated since the run started: an hour's amount is the difference to the hour before.
ACCUMULATED = ("TOT_PREC", "SNOW_GSP")
# Among this many nearest cells, the one closest to the place's elevation: in the mountains,
# neighboring cells can differ by hundreds of meters, and with them gusts and temperature.
NEIGHBORS = 4
# The lightning potential is the highest within this distance: a deterministic run often places
# a thunderstorm cell a few kilometers off, and one a few kilometers away is a danger already.
LIGHTNING_RADIUS_KM = 5
KM_PER_DEGREE = 111.2
# Fields read as the highest within LIGHTNING_RADIUS_KM, not at the place's cell.
AREA_MAX = ("LPI",)
# Longitude degrees are shorter than latitude degrees; at Switzerland's latitude by this.
LON_SCALE = float(np.cos(np.radians(46.8)))
SWISS = ZoneInfo("Europe/Zurich")


@dataclass(frozen=True)
class Run:
    model: str
    ref: datetime


@dataclass(frozen=True)
class Source:
    """Where an hour comes from: a run and its step (hours after the run's start)."""

    run: Run
    step: int


def nearest_cells(lon, lat, height, places, neighbors=NEIGHBORS):
    """Each place's grid cell: of the nearest cells, the one closest to its elevation."""
    tree = cKDTree(np.column_stack([np.asarray(lon) * LON_SCALE, np.asarray(lat)]))
    _, near = tree.query([[p["lon"] * LON_SCALE, p["lat"]] for p in places], k=neighbors)
    near = np.atleast_2d(near)
    cells = []
    for place, candidates in zip(places, near):
        if place["elevationM"] is None:
            cells.append(int(candidates[0]))
        else:
            gaps = np.abs(np.asarray(height)[candidates] - place["elevationM"])
            cells.append(int(candidates[int(np.argmin(gaps))]))
    return cells


def cells_within(lon, lat, places, radius_km=LIGHTNING_RADIUS_KM):
    """Each place's grid cells within `radius_km`: at least the nearest one."""
    tree = cKDTree(np.column_stack([np.asarray(lon) * LON_SCALE, np.asarray(lat)]))
    points = [[p["lon"] * LON_SCALE, p["lat"]] for p in places]
    _, nearest = tree.query(points, k=1)
    within = tree.query_ball_point(points, r=radius_km / KM_PER_DEGREE)
    return [np.array(sorted(set(cells) | {int(n)})) for cells, n in zip(within, np.atleast_1d(nearest))]


def map_cells(lon, lat, grid):
    """
    The nearest grid cell of each pixel's center, row by row from the northwest. The rows are
    evenly spaced in Web Mercator, as the browser stretches the picture between its corners.
    """
    x = grid["west"] + (np.arange(grid["width"]) + 0.5) * (grid["east"] - grid["west"]) / grid["width"]
    north, south = (np.arcsinh(np.tan(np.radians(grid[edge]))) for edge in ("north", "south"))
    y = north + (np.arange(grid["height"]) + 0.5) * (south - north) / grid["height"]
    lons, lats = np.meshgrid(x, np.degrees(np.arctan(np.sinh(y))))
    tree = cKDTree(np.column_stack([np.asarray(lon) * LON_SCALE, np.asarray(lat)]))
    return tree.query(np.column_stack([lons.ravel() * LON_SCALE, lats.ravel()]))[1]


def area_max(values, areas, missing):
    """Per place the highest value of its cells; None if all of them are missing."""
    result = []
    for cells in areas:
        known = values[cells][values[cells] != missing]
        result.append(float(known.max()) if known.size else None)
    return result


def plan_hours(runs, start, end):
    """
    For each hour from `start` to `end` (UTC, whole hours), the run it comes from: the latest
    ICON-CH1 run that covers it, else the latest ICON-CH2 run. Hours before the first one a
    run covers are left out; after it, stops at the first hour no run covers, so the hours are
    always consecutive.
    """
    hours = []
    hour = start
    while hour <= end:
        source = None
        for model in MODELS:
            covering = [r for r in runs if r.model == model and 1 <= _step(r, hour) <= LAST_STEP[model]]
            if covering:
                run = max(covering, key=lambda r: r.ref)
                source = Source(run, _step(run, hour))
                break
        if source is None and hours:
            break
        if source is not None:
            hours.append((hour, source))
        hour += timedelta(hours=1)
    return hours


def _step(run, hour):
    return int((hour - run.ref).total_seconds() // 3600)


def hourly_amount(total, before):
    """An accumulated field's amount in one hour; a missing value stays missing."""
    if total is None or before is None:
        return None
    return max(0.0, total - before)


def _download(request, timeout=120, tries=3):
    """The answer to a request or URL: MeteoSwiss's servers sometimes fail for a moment (503)."""
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except OSError:
            if attempt == tries - 1:
                raise
            time.sleep(5 * (attempt + 1))
    raise AssertionError("unreachable")


def _post(body):
    request = urllib.request.Request(
        f"{STAC}/search", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}
    )
    return json.loads(_download(request, timeout=60))


def _search(body):
    items, page = [], _post(body)
    while True:
        items += page["features"]
        following = next((link for link in page.get("links", []) if link["rel"] == "next"), None)
        if following is None:
            return items
        page = _post({**body, **following.get("body", {})})


def _files(run, variable):
    """step → download URL of one run's control file for a variable."""
    items = _search(
        {
            "collections": [COLLECTION.format(run.model)],
            "forecast:reference_datetime": run.ref.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "forecast:variable": variable,
            "forecast:perturbed": False,
            "limit": 100,
        }
    )
    files = {}
    for item in items:
        horizon = item["properties"]["forecast:horizon"]  # "P1DT09H00M00S"
        days, rest = horizon[1:].split("D")
        step = int(days) * 24 + int(rest[1:].split("H")[0])
        files[step] = next(iter(item["assets"].values()))["href"]
    return files


def _runs(model, since):
    """The runs that started after `since`, newest first."""
    items = _search(
        {
            "collections": [COLLECTION.format(model)],
            "forecast:variable": "CLCT",
            "forecast:perturbed": False,
            "forecast:horizon": "P0DT01H00M00S",
            "limit": 100,
        }
    )
    refs = {datetime.fromisoformat(i["properties"]["forecast:reference_datetime"].replace("Z", "+00:00")) for i in items}
    return sorted((Run(model, ref) for ref in refs if ref >= since), key=lambda r: r.ref, reverse=True)


def _complete(run):
    """The run's files per variable, or None while MeteoSwiss is still publishing it."""
    files = {variable: _files(run, variable) for variable in INSTANT + ACCUMULATED}
    if all(set(range(1, LAST_STEP[run.model] + 1)) <= set(steps) for steps in files.values()):
        return files
    return None


def _field(message):
    """A file's values on the whole grid, and the number that stands for a missing one."""
    handle = eccodes.codes_new_from_message(message)
    try:
        return eccodes.codes_get_values(handle), eccodes.codes_get(handle, "missingValue")
    finally:
        eccodes.codes_release(handle)


def picture(values, missing, cells):
    """The values at a map's cells, NaN where missing."""
    at = values[cells]
    return np.where(at == missing, np.nan, at).astype("<f4")


def picture_max(pixels, grid, radius_km=LIGHTNING_RADIUS_KM):
    """Per pixel the highest value within `radius_km`; a missing one stays missing."""
    rows = pixels.reshape(grid["height"], grid["width"])
    per_pixel = (grid["north"] - grid["south"]) * KM_PER_DEGREE / grid["height"]
    reach = np.arange(-int(radius_km / per_pixel), int(radius_km / per_pixel) + 1) * per_pixel
    disc = np.hypot(*np.meshgrid(reach, reach)) <= radius_km
    highest = maximum_filter(np.nan_to_num(rows, nan=-np.inf), footprint=disc, mode="nearest")
    return np.where(np.isnan(rows), np.nan, highest).astype("<f4").ravel()


def _grid(model):
    """The cells' longitude, latitude and terrain height, from the model's constants file."""
    assets = json.loads(_download(f"{STAC}/collections/{COLLECTION.format(model)}", timeout=60))["assets"]
    url = next(a["href"] for name, a in assets.items() if name.startswith("horizontal_constants"))
    data = _download(url)
    fields, offset = {}, 0
    while offset < len(data):
        handle = eccodes.codes_new_from_message(data[offset:])
        try:
            fields.setdefault(eccodes.codes_get(handle, "shortName"), eccodes.codes_get_values(handle))
            offset += eccodes.codes_get(handle, "totalLength")
        finally:
            eccodes.codes_release(handle)
    return fields["tlon"], fields["tlat"], fields["h"]


def main(input_path, out_path, maps_path, now=None):
    given = json.load(open(input_path))
    places, grid = given["places"], given["map"]
    now = now or datetime.now(timezone.utc)
    start = datetime.combine(now.astimezone(SWISS).date(), datetime.min.time(), SWISS).astimezone(timezone.utc)

    # The newest complete ICON-CH2 run, and the complete ICON-CH1 runs since shortly before
    # `start` (each starts 3 hours after the one before). Runs older than about 22 hours are
    # left out: MeteoSwiss removes their first files 24 hours after publishing them.
    runs, files = [], {}
    for run in _runs("ch2", now - timedelta(hours=24)):
        if (found := _complete(run)) is not None:
            runs.append(run)
            files[run] = found
            break
    for run in _runs("ch1", max(start - timedelta(hours=3), now - timedelta(hours=22))):
        if (found := _complete(run)) is not None:
            runs.append(run)
            files[run] = found
    if not any(r.model == "ch2" for r in runs):
        raise SystemExit("No complete ICON-CH2 run is published")
    newest = max(r.ref for r in runs if r.model == "ch2")
    # A run GitHub starts hours late (it delays scheduled runs) finds midnight only in runs
    # that are too old; the forecast then starts a few hours later, still before today's window.
    hours = plan_hours(runs, start, newest + timedelta(hours=LAST_STEP["ch2"]))
    if not hours:
        raise SystemExit("No run covers any hour from midnight on")
    print(f"Hours from {hours[0][0].isoformat()} to {hours[-1][0].isoformat()}", file=sys.stderr)

    cells = {}
    areas = {}
    heights = {}
    pixels = {}
    for model in {r.model for r in runs}:
        lon, lat, height = _grid(model)
        cells[model] = nearest_cells(lon, lat, height, places)
        areas[model] = cells_within(lon, lat, places)
        pixels[model] = map_cells(lon, lat, grid)
        heights[model] = [round(float(height[c])) for c in cells[model]]

    # Every file needed: each hour's, and the hour before for accumulated fields.
    wanted = set()
    for _, source in hours:
        for variable in INSTANT + ACCUMULATED:
            wanted.add((source.run, variable, source.step))
        for variable in ACCUMULATED:
            if source.step > 1:
                wanted.add((source.run, variable, source.step - 1))

    # The maps' pictures: each variable in the hours of the day it is needed for, as (variable, hour's index).
    drawn = [
        (variable, i)
        for variable, (first, end) in grid["hours"].items()
        for i, (hour, _) in enumerate(hours)
        if first <= hour.astimezone(SWISS).hour < end
    ]
    kept = set()
    for variable, i in drawn:
        source = hours[i][1]
        kept.add((source.run, variable, source.step))
        if variable in ACCUMULATED:
            kept.add((source.run, variable, source.step - 1))

    def fetch(key):
        run, variable, step = key
        field, missing = _field(_download(files[run][variable][step]))
        if variable in AREA_MAX:
            at_places = area_max(field, areas[run.model], missing)
        else:
            at_places = [None if v == missing else float(v) for v in field[cells[run.model]]]
        if key not in kept:
            return key, at_places, None
        drawing = picture(field, missing, pixels[run.model])
        return key, at_places, picture_max(drawing, grid) if variable in AREA_MAX else drawing

    values, pictures = {}, {}
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for key, at_places, drawing in pool.map(fetch, sorted(wanted, key=lambda k: (k[0].model, k[0].ref, k[1], k[2]))):
            values[key] = at_places
            if drawing is not None:
                pictures[key] = drawing

    with open(maps_path, "wb") as out:
        header = {"hours": [hour.strftime("%Y-%m-%dT%H:00Z") for hour, _ in hours], "pictures": drawn}
        out.write(json.dumps(header).encode() + b"\n")
        for variable, i in drawn:
            run, step = hours[i][1].run, hours[i][1].step
            drawing = pictures[(run, variable, step)]
            if variable in ACCUMULATED and step > 1:
                drawing = np.maximum(drawing - pictures[(run, variable, step - 1)], 0)
            out.write(drawing.astype("<f4").tobytes())

    with open(out_path, "w") as out:
        for i in range(len(places)):
            line = {"time": [], "model": [], "heightM": {m: heights[m][i] for m in heights}}
            for variable in INSTANT:
                line[variable] = []
            line["precipitationMm"], line["snowfallMm"] = [], []
            for hour, source in hours:
                run, step = source.run, source.step
                line["time"].append(hour.strftime("%Y-%m-%dT%H:00Z"))
                line["model"].append(run.model)
                for variable in INSTANT:
                    line[variable].append(values[(run, variable, step)][i])
                for variable, name in (("TOT_PREC", "precipitationMm"), ("SNOW_GSP", "snowfallMm")):
                    before = values[(run, variable, step - 1)][i] if step > 1 else 0.0
                    line[name].append(hourly_amount(values[(run, variable, step)][i], before))
            out.write(json.dumps(line, separators=(",", ":")) + "\n")

    used = sorted({(s.run.model, s.run.ref.strftime("%d.%m. %H UTC")) for _, s in hours})
    print(f"{len(places)} places, {len(hours)} hours from {hours[0][0]:%d.%m. %H:00} UTC; {len(wanted)} files; runs {used}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])

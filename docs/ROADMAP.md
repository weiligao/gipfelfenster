# Roadmap

Gipfelfenster is built in small increments. Each takes about 1–2 weeks of evenings, goes live in production, gives one result you can use, and has an acceptance test (automated where possible, plus a short manual check described in the PR).

**How this file is kept:** it shows what comes next and why. When an increment ships, its block shrinks to one line linking to the release notes; how it works lives in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped in the [changelog](../CHANGELOG.md). Decisions stay while they hold and are updated when they change. Each increment names the sources it adds; [DATA-SOURCES.md](DATA-SOURCES.md) has their details and licences.

## Decisions

| Topic | Decision |
|---|---|
| Users | Public, with travel from Zürich HB first; user-chosen home stations later |
| Season | Winter first: ski and snowshoe tours. Then hiking, then via ferrata, high tours and climbing |
| Travel time | Computed every night for the actual next 14 days from each origin (Zürich HB for now). User-chosen home stations add more origins (see "Your own home station" below) |
| Start and end | Only Camptocamp routes with an access point and a stop within 2 km; a traverse also needs a second access point (its end). Travel time counts there and back |
| Duration | None: the app doesn't estimate how long a tour takes; the user judges whether the last journey home works |
| Go/no-go | The app measures, the user sets the limits (avalanche danger, weather, snow). The app never says "safe" |
| Avalanches | Only for ski and snowshoe tours: maximum danger level at the route's elevation and aspect, default 2 |
| Conditions | Camptocamp outings are shown and linked only (CC BY-NC-ND) |
| Access | Production is public, cache-first and rate-limited |
| Language | German UI, i18n ready for English |
| Multi-day tours, huts | Last: they need hut data, available only through SAC |

## Phase 0: winter, ski and snowshoe tours

### Increment 1: Ski and snowshoe tours that fit my day

Done in [v1.0.0](https://github.com/weiligao/gipfelfenster/releases/tag/v1.0.0). Sources: Camptocamp routes (CC BY-SA), GTFS stops.

### Increment 2: Can I get there and back by train?

Done, except the live check (see the [changelog](../CHANGELOG.md)): travel times from Zürich HB every night, date filter, travel-time limit, the shortest journey there and back per tour. Source: the GTFS timetable.

- **Still open:** live check of the top 10 with OJP (opentransportdata.swiss, API key), behind a cached, rate-limited `/api/connection`.
- **Acceptance still to do:** 10 random (stop, date) pairs against the SBB app within ±5 min; the nightly run without failures for a week.

### Increment 3: Weather and snow for the day

- **Value:** for the chosen day, up to about 5 days ahead, each tour gets two ratings, Wetter and Verhältnisse, each Gut / Mittel / Schlecht, with one filter each (default Gut). Details on hover: the forecast per half day at each point, and a link to MeteoSwiss's local forecast for the start.
- **Sources:** Open-Meteo with MeteoSwiss ICON-CH1/CH2; swisstopo's locality directory for the MeteoSwiss link.
- **Contents:**
  - Done: the way back counts only until 30 minutes after sunset; summits, passes and localities kept as weather points; the weather pipeline (twice a day, values per point, date and activity window); the two ratings with their columns, filters (default Gut) and tooltips; the page "So rechnet Gipfelfenster"; the sources listed in the Impressum.
  - Open: compare 3 tours with the MeteoSwiss local forecast and tune the thresholds.
- **Wetter:** thunderstorm, precipitation, gusts, wind chill and fog during the activity's window (ski and snowshoe 08–16) at the tour's access points, summits and passes. **Verhältnisse:** the thinnest snow depth over those points; the avalanche danger joins it in increment 4. Fresh snow over 48 h is shown, not rated.
- **Later:** weather points every 500 m with swissALTI3D elevations, summit wind from pressure levels, freezing level, visibility, overnight refreeze, "skis on from", forecasts after day 5 (ECMWF, marked uncertain).
- **Computed ahead:** a GitHub Action computes the values a few times a day; the page never calls the weather service per search (see ARCHITECTURE.md, "Decisions for later increments").
- **Acceptance:** rating unit tests with weather fixtures; 3 tours compared with the MeteoSwiss local forecast.

### Increment 4: Avalanche danger on my route, with slopes

- **Value:** for ski and snowshoe tours, a maximum danger level (default 2); each tour shows the level at its elevation and aspect and the avalanche problems, with the bulletin link. Where the route has a line, the steepest slopes and their aspects along it, and SLF's graphical reduction method shown as information, never a verdict; without a line, "Steilheit unbekannt".
- **Sources:** SLF bulletin (CAAML) and warning regions; Camptocamp route lines (`geom_detail`, CC BY-SA) where they exist; swissALTI3D for slope and aspect.
- **First task:** measure how many imported routes have a line (from `source_records`); the saved fixtures have none.
- **Acceptance:** fixtures for several bulletin cases; 5 routes compared with the White Risk map; not shown for other activities (Playwright).

### Increment 5: Measured snow and recent reports

- **Value:** what was measured now and in the last days (not forecast): snow depth and new snow from the nearest station at a similar elevation, and the latest Camptocamp outings (date, condition rating, link). Also checks the forecast model's snow depth against the measurements.
- **Sources:** SLF IMIS and observer stations (registration for live data first); MeteoSwiss open station data; Camptocamp outings (show and link only, CC BY-NC-ND); optionally Copernicus Sentinel-2 snow cover.
- **Acceptance:** anonymised fixtures (no author names); links work; "no report in the last 14 days" shown correctly.

### Increment 6: Your own home station

- **Value:** each user enters their station; travel times are computed from it.
- **Sources:** GTFS (more origins, then hubs); OJP for home ↔ hub; SIRI-SX disruptions on opentransportdata.swiss.
- **Approach,** measured on the first runs (about 6 minutes of GitHub Actions and 7 MB per origin for 14 days, twice that while the previous night is kept, so Neon's free 1 GB holds roughly 50–70 origins and one job about 60), in order:
  1. **Each station once:** users share stations, so origins grow much more slowly than users.
  2. **Parallel jobs:** a GitHub Actions matrix (free for public repos), each job computing a share of the origins and saving its rows under the same new version as it finishes; a final job switches to it, and the next run deletes rows of a version that never went live.
  3. **Hubs,** past roughly 50–70 origins: about 50 hub stations precomputed, the user's trip to the 2–3 nearest hubs checked live with OJP (see ARCHITECTURE.md, "Scaling to many origins"). Storage and nightly compute then stay fixed.
  - **Ruled out:** computing a station on demand. A scan takes about 25 seconds per day, too slow for a page and far beyond Vercel Hobby's 4 CPU-hours a month.
  - **Also needed:** the station stays in the URL and the browser, never on the server (privacy check); stricter rate limits; licence check.

### Increment 7: Hiking, with merged sources

- **Value:** summer hiking tours, with their own weather limits (thunderstorms, snow line), from more than one source without duplicates.
- **Sources:** Camptocamp hiking routes; swissTLM3D hiking network (swisstopo, open); OSM (ODbL: attribution; share-alike only for a published derived database).
- **Code and schema:** each source in its own `sources/<source>/` folder and `import-<source>` workflow; stable own IDs, `leg_links` and activity profiles (see ARCHITECTURE.md, "Decisions for later increments").
- **Merging at leg level:** a candidate is the same leg when its line overlaps the other's within a 50 m buffer by at least about 70 % and the end points lie within 200 m. Merged legs keep every source; otherwise they stay separate. The thresholds are tuned on a hand-checked sample.
- **Search at this size:** measure the cached size per activity after merging. Below about 10,000 tours per activity (about 1.5 MB compact), filtering in memory stays. Above that, the coarse filters move into Postgres: an indexed query over activity, grade, ascent, duration and the stops reachable within the travel limit (from the travel rows in memory) returns compact candidate rows only; the day plan and sorting stay in memory.

### Increment 8: On the map

- **Value:** results on a swisstopo map, coloured by result, with a slope > 30° layer; list and map stay in sync. The map always has the list as its accessible equivalent.
- **Sources:** swisstopo tiles (WMTS) and the slope layer.
- **`/api/search`:** the map (and later the MCP endpoint) reads the results from a public route with CDN caching (`s-maxage` until the next nightly run, `stale-while-revalidate`), keyed by the full query, so repeated queries cost no function call.
- **Acceptance:** Playwright on desktop and phone with axe; list and map show the same tours; no horizontal scrolling.

## Later, in this order

1. **More tour types:** via ferrata, high tours, alpine and rock climbing, with their grades and weather (dry rock, thunderstorms). Sources: Camptocamp; OSM `via_ferrata`.
2. **Car travel:** travel by car as an alternative to public transport. Sources: the OSM road network (self-hosted routing or openrouteservice), parking from OSM.
3. **MCP endpoint:** the search for AI assistants, with sources and licences in every response. No new source.
4. **Wildlife rest zones:** routes crossing one are marked, and the zones appear as a map layer. Source: BAFU Wildruhezonen und Wildschutzgebiete (open, geo.admin).
5. **Proprietary data or an SAC partnership, last:** SAC Tourenportal data and the SAC ski-route layer; hut availability and reservations, with which multi-day hut tours come.

Not planned: filling missing winter route lines from OSM paths (ski routes don't follow summer trails).

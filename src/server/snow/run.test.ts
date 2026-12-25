import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { webMercatorToLonLat } from "@/lib/geo";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route1489451 from "@/lib/sources/camptocamp/fixtures/route-1489451.json";
import imisMeasurements from "@/lib/sources/slf/fixtures/imis-measurements-2026-12-16.json";
import imisStations from "@/lib/sources/slf/fixtures/imis-stations-2026-12-16.json";
import studyPlotMeasurements from "@/lib/sources/slf/fixtures/study-plot-measurements-2026-12-16.json";
import studyPlotStations from "@/lib/sources/slf/fixtures/study-plot-stations-2026-12-16.json";
import type { WithDb } from "@/server/db/client";
import { queryRows, type Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { replaceStops, writeDayTours } from "@/server/sources/camptocamp/store";
import type { MeteoSwissStationClient } from "@/server/sources/meteoswiss/stations";
import type { SlfMeasurementClient } from "@/server/sources/slf/measurements";
import { runSnow } from "./run";
import { loadMeasuredSnow, snowMeta } from "./store";
import { NamedPlaces } from "@/lib/tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);

const T1 = new Date("2026-12-16T08:00:00Z");

const slf: SlfMeasurementClient = {
  stations: (network) => Promise.resolve(network === "slf-imis" ? imisStations : studyPlotStations),
  measurements: (network) => Promise.resolve(network === "slf-imis" ? imisMeasurements : studyPlotMeasurements),
};

// MeteoSwiss: Gütsch ob Andermatt (automatic) and a manual station far from both tours, cut to the columns read.
const STATIONS = [
  "station_abbr;station_name;station_height_masl;station_coordinates_wgs84_lat;station_coordinates_wgs84_lon",
  "GUE;Gütsch ob Andermatt;2283.0;46.652;8.616",
  "ARO;Arosa;1878.0;46.792661;9.679014",
].join("\n");
const INVENTORY = [
  "station_abbr;parameter_shortname;meas_cat_nr;data_since;data_till;owner",
  "GUE;htoauts0;1;01.01.2010 00:00;;MeteoSchweiz",
  "ARO;htoauts0;1;01.01.2010 00:00;;MeteoSchweiz",
  "GUE;hto000d0;1;01.01.2010 00:00;;MeteoSchweiz",
  "ARO;hto000d0;1;01.01.2010 00:00;;MeteoSchweiz",
].join("\n");

function fakeMeteoSwiss(): MeteoSwissStationClient {
  return {
    stationList: () => Promise.resolve(STATIONS),
    inventory: () => Promise.resolve(INVENTORY),
    stationData: vi.fn((network: string) =>
      Promise.resolve(
        network === "meteoswiss-automatic"
          ? "station_abbr;reference_timestamp;htoauts0\nGUE;16.12.2026 07:30;47\n"
          : // The manual reading is from a week ago: too old to count.
            "station_abbr;reference_timestamp;hto000d0\nGUE;09.12.2026 00:00;30\n",
      ),
    ),
  };
}

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  // The Oberalp traverse and a tour near Semsales.
  await replaceStops(
    db,
    [
      { id: "8501002", name: "Oberalppass", lon: 8.6701, lat: 46.6621 },
      { id: "8501003", name: "Andermatt", lon: 8.5934, lat: 46.6385 },
      { id: "8501007", name: "Les Paccots", lon: 6.949, lat: 46.523 },
      { id: "8501008", name: "Semsales", lon: 6.9269, lat: 46.574 },
    ],
    T1,
  );
  await writeDayTours(
    db,
    [route157754, route1489451].map((raw) => mapRoute(raw, NO_NAMES, T1.toISOString())),
    T1,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("runSnow", () => {
  it("lists the stations near a tour's waypoints when it has no line, as measured", async () => {
    const meteoswiss = fakeMeteoSwiss();
    const result = await runSnow({ withDb, slf, meteoswiss, now: () => T1 });
    // The Oberalp traverse (ski) and the snowshoe tour near Semsales; the hike there isn't searched.
    expect(result).toMatchObject({ tours: 2, matched: 1 });
    // Only stations near a tour are asked for their data: Gütsch, not Arosa.
    expect(meteoswiss.stationData).toHaveBeenCalledTimes(2);
    expect(meteoswiss.stationData).not.toHaveBeenCalledWith(expect.anything(), "ARO");

    expect(await snowMeta(db)).toEqual({ version: result.version, computedAt: T1.toISOString() });
    const data = await loadMeasuredSnow(db, result.version);
    const tours = await queryRows<{ id: number; activity: string }>(db, sql`SELECT id, activity FROM legs`);
    const idOf = (activity: string) => String(tours.find((tour) => tour.activity === activity)?.id);
    expect(Object.keys(data?.legStations ?? {})).toEqual([idOf("skitouring")]);
    // Andermatt (1,436 m): SLF's manual station there, read at 07:00 Swiss time.
    expect(data?.legStations[idOf("skitouring")]?.map(({ key }) => key)).toContain("slf-manual:2AN0");
    expect(data?.stations["slf-manual:2AN0"]).toEqual({
      network: "slf-manual",
      code: "2AN0",
      name: "Andermatt",
      elevationM: 1440,
      depthCm: 40,
      measuredAt: "2026-12-16T06:00:00.000Z",
    });
  });

  it("asks for and lists stations along the line of a tour that needs snow, not of the hike", async () => {
    // The hike and snowshoe tour near Semsales with a made-up line that climbs to 2,200 m, far above its
    // waypoints (up to 1,514 m), and a made-up MeteoSwiss station beside its top.
    const [x, y] = [774_798, 5_863_872];
    const line = {
      type: "LineString",
      coordinates: [
        [x, y, 1000],
        [x + 3000, y, 2200],
      ],
    };
    const withLine = { ...route1489451, geometry: { geom_detail: JSON.stringify(line) } };
    await writeDayTours(
      db,
      [route157754, withLine].map((raw) => mapRoute(raw, NO_NAMES, T1.toISOString())),
      T1,
    );
    const top = webMercatorToLonLat([x + 3000, y]);
    const meteoswiss: MeteoSwissStationClient = {
      ...fakeMeteoSwiss(),
      stationList: () => Promise.resolve(`${STATIONS}\nTOP;Oben;2150.0;${top.lat};${top.lon}`),
      inventory: () => Promise.resolve(`${INVENTORY}\nTOP;htoauts0;1;01.01.2010 00:00;;MeteoSchweiz`),
    };

    const result = await runSnow({ withDb, slf, meteoswiss, now: () => T1 });
    expect(result).toMatchObject({ tours: 2, matched: 2 });
    const data = await loadMeasuredSnow(db, result.version);
    const [snowshoeTour] = await queryRows<{ id: number }>(db, sql`SELECT id FROM legs WHERE activity = 'snowshoeing'`);
    expect(data?.legStations[String(snowshoeTour?.id)]).toContainEqual({
      key: "meteoswiss-automatic:TOP",
      distanceKm: 0,
    });
    expect(data?.stations["meteoswiss-automatic:TOP"]).toMatchObject({ name: "Oben", elevationM: 2150, depthCm: 47 });
  });

  it("counts a station in both of MeteoSwiss's networks once, with the later measurement", async () => {
    const meteoswiss: MeteoSwissStationClient = {
      ...fakeMeteoSwiss(),
      stationData: (network) =>
        Promise.resolve(
          network === "meteoswiss-automatic"
            ? "station_abbr;reference_timestamp;htoauts0\nGUE;16.12.2026 07:30;47\n"
            : "station_abbr;reference_timestamp;hto000d0\nGUE;15.12.2026 00:00;30\n",
        ),
    };
    const result = await runSnow({ withDb, slf, meteoswiss, now: () => T1 });
    const data = await loadMeasuredSnow(db, result.version);
    expect(data?.stations["meteoswiss-automatic:GUE"]?.depthCm).toBe(47);
    expect(data?.stations["meteoswiss-manual:GUE"]).toBeUndefined();
  });

  it("leaves out measurements older than 3 days", async () => {
    // Without SLF's values, the Oberalppass (2,043 m) gets Gütsch's automatic station, 4 km away;
    // its manual reading, a week old, doesn't count.
    const silent: SlfMeasurementClient = { ...slf, measurements: () => Promise.resolve([]) };
    const result = await runSnow({ withDb, slf: silent, meteoswiss: fakeMeteoSwiss(), now: () => T1 });
    const data = await loadMeasuredSnow(db, result.version);
    expect(Object.keys(data?.stations ?? {})).toEqual(["meteoswiss-automatic:GUE"]);
    expect(data?.stations["meteoswiss-automatic:GUE"]).toMatchObject({
      depthCm: 47,
      measuredAt: "2026-12-16T07:30:00.000Z",
    });
    expect(result.matched).toBe(1);
  });
});

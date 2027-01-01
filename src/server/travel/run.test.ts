import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { asc, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import hike from "@/lib/sources/camptocamp/fixtures/route-1944951.json";
import { decodeBikeRow } from "@/lib/travel/bike-rows";
import { decodeTravelRow } from "@/lib/travel/rows";
import { replaceStops, writeDayTours } from "@/server/sources/camptocamp/store";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { loadFeed } from "./feed";
import { decodeCatchments } from "./catchments";
import { runTravelTimes } from "./run";
import { loadCatchments, loadHubLegs, loadTravelDay, travelMeta } from "./store";
import { NamedPlaces } from "@/lib/tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

// A tiny GTFS feed in the Swiss feed's shape, written to a temporary folder.
const HEADERS = {
  "agency.txt": "agency_id,agency_name,agency_url,agency_timezone",
  "routes.txt": "route_id,agency_id,route_short_name,route_long_name,route_desc,route_type",
  "stops.txt": "stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station,platform_code,original_stop_id,didok",
  "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date",
  "calendar_dates.txt": "service_id,date,exception_type",
  "trips.txt": "route_id,service_id,trip_id,trip_headsign,trip_short_name,direction_id,block_id,original_trip_id,hints",
  "frequencies.txt": "trip_id,start_time,end_time,headway_secs,exact_times",
  "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type",
  "transfers.txt":
    "from_stop_id,to_stop_id,from_route_id,to_route_id,from_trip_id,to_trip_id,transfer_type,min_transfer_time,service_id",
};
type FeedFiles = Record<keyof typeof HEADERS, string[]>;

const q = (...fields: string[]) => fields.map((f) => `"${f}"`).join(",");

const FEED: FeedFiles = {
  "agency.txt": [q("11", "SBB", "", ""), q("801", "PostAuto AG", "", "")],
  "routes.txt": [q("r", "11", "IR", "", "", "103"), q("bus", "801", "401", "", "", "700")],
  "stops.txt": [
    q("Parentch:1:sloid:3000", "Zürich HB", "47.378", "8.540", "1", "", "", "", "8503000"),
    q("ch:1:sloid:3000:1:1", "Zürich HB", "47.378", "8.540", "", "Parentch:1:sloid:3000", "1", "", "8503000"),
    q("ch:1:sloid:9", "Zürich HB, Bus", "47.377", "8.541", "", "Parentch:1:sloid:9", "", "", "8500009"),
    q("ch:1:sloid:1002", "Oberalppass", "46.662", "8.670", "", "Parentch:1:sloid:1002", "", "", "8501002"),
    q("ch:1:sloid:1003", "Andermatt", "46.638", "8.593", "", "Parentch:1:sloid:1003", "", "", "8501003"),
    q("ch:1:sloid:1004", "Gütsch", "46.650", "8.610", "", "Parentch:1:sloid:1004", "", "", "8501004"),
    // A stop without a Swiss stop number is left out.
    q("de:1:1", "Abroad", "47.6", "8.6", "", "", "", "", ""),
  ],
  "calendar.txt": [
    q("TA", "1", "1", "1", "1", "1", "1", "1", "20261213", "20271211"),
    q("SA", "0", "0", "0", "0", "0", "1", "0", "20261213", "20271211"),
  ],
  // The Saturday-only service doesn't run on 2027-01-16.
  "calendar_dates.txt": [q("SA", "20270116", "2")],
  "trips.txt": [
    q("r", "TA", "out", "", "", "", "", "", ""),
    q("r", "TA", "back", "", "", "", "", "", ""),
    q("r", "TA", "pass", "", "", "", "", "", ""),
    q("r", "SA", "saturday", "", "", "", "", "", ""),
    q("r", "TA", "lift", "", "", "", "", "", "VN"),
    q("r", "TA", "early", "", "", "", "", "", ""),
    q("r", "TA", "late", "", "", "", "", "", ""),
  ],
  // A lift up from Andermatt every 30 minutes, 09:00 to 10:00; and one for a trip not running.
  "frequencies.txt": [
    q("lift", "09:00:00", "10:00:00", "1800", "0"),
    q("saturday", "07:00:00", "08:00:00", "600", "0"),
  ],
  "stop_times.txt": [
    // Zürich HB 06:00 → Andermatt 08:00 → Oberalppass 08:30.
    q("out", "06:00:00", "06:00:00", "ch:1:sloid:3000:1:1", "1", "0", "0"),
    q("out", "08:00:00", "08:00:00", "ch:1:sloid:1003", "2", "0", "0"),
    q("out", "08:30:00", "08:30:00", "ch:1:sloid:1002", "3", "0", "0"),
    // Oberalppass 14:00 → Andermatt 14:30, then Andermatt 15:00 → bus stop at Zürich HB 17:00.
    q("pass", "14:00:00", "14:00:00", "ch:1:sloid:1002", "1", "0", "0"),
    q("pass", "14:30:00", "14:30:00", "ch:1:sloid:1003", "2", "0", "0"),
    q("back", "15:00:00", "15:00:00", "ch:1:sloid:1003", "1", "0", "0"),
    q("back", "17:00:00", "17:00:00", "ch:1:sloid:9", "2", "0", "0"),
    // Would be faster, but doesn't run on the date.
    q("saturday", "07:00:00", "07:00:00", "ch:1:sloid:3000:1:1", "1", "0", "0"),
    q("saturday", "07:30:00", "07:30:00", "ch:1:sloid:1003", "2", "0", "0"),
    q("lift", "09:00:00", "09:00:00", "ch:1:sloid:1003", "1", "0", "0"),
    q("lift", "09:10:00", "09:10:00", "ch:1:sloid:1004", "2", "0", "1"),
    // For someone living in Andermatt: to Zürich HB 05:00 → 07:00, back 18:00 → 20:00.
    q("early", "05:00:00", "05:00:00", "ch:1:sloid:1003", "1", "0", "0"),
    q("early", "07:00:00", "07:00:00", "ch:1:sloid:3000:1:1", "2", "0", "0"),
    q("late", "18:00:00", "18:00:00", "ch:1:sloid:3000:1:1", "1", "0", "0"),
    q("late", "20:00:00", "20:00:00", "ch:1:sloid:1003", "2", "0", "0"),
  ],
  "transfers.txt": [
    q("ch:1:sloid:3000", "ch:1:sloid:3000", "", "", "", "", "2", "420", ""),
    q("ch:1:sloid:9", "ch:1:sloid:3000:1:1", "", "", "", "", "2", "180", ""),
    // Rules for particular trips are left out.
    q("ch:1:sloid:1003", "ch:1:sloid:1003", "", "", "pass", "back", "1", "0", ""),
  ],
};

function writeFeed(files: FeedFiles): string {
  const dir = mkdtempSync(join(tmpdir(), "gtfs-"));
  for (const [name, lines] of Object.entries(files)) {
    writeFileSync(join(dir, name), `﻿${[HEADERS[name as keyof FeedFiles], ...lines].join("\n")}\n`);
  }
  return dir;
}

/** A stop-times line of FEED by position. */
const stopTime = (i: number): string => FEED["stop_times.txt"][i] ?? "";

const dirs: string[] = [];
const feedDir = (files: FeedFiles = FEED) => {
  const dir = writeFeed(files);
  dirs.push(dir);
  return dir;
};

let client: PGlite;
let db: Db;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  // The tours: the Oberalppass–Andermatt traverse, with its two stops, and a hike from Gütsch.
  const now = new Date("2027-01-10T03:00:00Z");
  await replaceStops(
    db,
    [
      { id: "8501002", name: "Oberalppass", lon: 8.6701, lat: 46.6621 },
      { id: "8501003", name: "Andermatt", lon: 8.5934, lat: 46.6385 },
      { id: "8501004", name: "Gütsch", lon: 8.61, lat: 46.65 },
    ],
    now,
  );
  const [access] = hike.associations.waypoints.filter((waypoint) => waypoint.waypoint_type === "access");
  const hikeFromGuetsch = {
    ...hike,
    associations: {
      waypoints: [
        {
          ...access,
          document_id: 900001,
          geometry: { geom: JSON.stringify({ type: "Point", coordinates: [958460.816, 5885131.116] }) },
        },
      ],
    },
  };
  await writeDayTours(
    db,
    [route157754, hikeFromGuetsch].map((raw) => mapRoute(raw, NO_NAMES, now.toISOString())),
    now,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("loadFeed", () => {
  it("joins platforms into stations and reads change times and walks", async () => {
    const { feed, stopIndex, changeMinutes, footpaths } = await loadFeed(feedDir(), ["20270115", "20270116"]);
    expect([...stopIndex.keys()].sort()).toEqual(["8500009", "8501002", "8501003", "8501004", "8503000"]);
    expect(changeMinutes.get(stopIndex.get("8503000") ?? -1)).toBe(7);
    expect(footpaths).toEqual([{ from: stopIndex.get("8500009"), to: stopIndex.get("8503000"), minutes: 3 }]);
    // The Saturday trip doesn't run: the 15th is a Friday and the 16th is canceled.
    expect(feed.tripDays.length).toBe(6);
    expect([...feed.frequencies.values()]).toEqual([[{ start: 540, end: 600, headway: 30 }]]);
    expect([...feed.callFlags]).toContain(2);
  });

  it("fails on stop times it can't put in order", async () => {
    const split = {
      ...FEED,
      "stop_times.txt": [stopTime(0), stopTime(3), stopTime(1)],
    };
    await expect(loadFeed(feedDir(split), ["20270116"])).rejects.toThrow("more than one block");
    const backwards = { ...FEED, "stop_times.txt": [stopTime(1), stopTime(0)] };
    await expect(loadFeed(feedDir(backwards), ["20270116"])).rejects.toThrow("out of order");
    const unknown = { ...FEED, "stop_times.txt": [q("out", "06:00:00", "06:00:00", "nowhere", "1", "0", "0")] };
    await expect(loadFeed(feedDir(unknown), ["20270116"])).rejects.toThrow("unknown stop nowhere");
  });
});

describe("runTravelTimes", () => {
  const options = (now: string) => ({
    withDb: <T>(step: (db: Db) => Promise<T>) => step(db),
    feedDir: feedDir(),
    origins: [{ id: "8503000", name: "Zürich HB" }],
    firstDate: "2027-01-16",
    days: 2,
    now: () => new Date(now),
  });

  it("stores the journeys to and from every trailhead, per date and direction", async () => {
    const result = await runTravelTimes(options("2027-01-16T02:30:00Z"));
    expect(result).toEqual({
      version: 1,
      trailheads: 3,
      onTheWay: 0,
      reached: [{ origin: "8503000", out: 2, back: 2 }],
      computed: 2,
      reused: 0,
      bytes: { trailheads: expect.any(Number), legs: expect.any(Number), bike: expect.any(Number) },
      hasBikeMarks: true,
    });

    const all = await db
      .select()
      .from(schema.travelRows)
      .orderBy(asc(schema.travelRows.serviceDate), asc(schema.travelRows.direction));
    const isBike = (r: { direction: string }) => r.direction.startsWith("bike-");
    expect(all.filter((r) => isBike(r) && r.serviceDate === "2027-01-16").map((r) => r.direction)).toEqual([
      "bike-back",
      "bike-from-hub",
      "bike-out",
      "bike-to-hub",
    ]);
    const rows = all.filter((r) => !isBike(r));
    expect(rows.map((r) => `${r.serviceDate} ${r.direction}`)).toEqual([
      "2027-01-16 back",
      "2027-01-16 catchments",
      "2027-01-16 from-hub",
      "2027-01-16 out",
      "2027-01-16 to-hub",
      "2027-01-17 back",
      "2027-01-17 catchments",
      "2027-01-17 from-hub",
      "2027-01-17 out",
      "2027-01-17 to-hub",
    ]);
    const [backRow, catchmentsRow, fromHubRow, outRow, toHubRow] = rows;
    // The compact format.
    expect(rows.filter((r) => r.direction !== "catchments").map((r) => r.data[0])).toEqual([2, 2, 2, 2, 2, 2, 2, 2]);
    const out = decodeTravelRow(outRow?.data ?? new Uint8Array());
    expect(out.get("8501003")).toEqual([{ departure: 360, arrival: 480 }]);
    expect(out.get("8501002")).toEqual([{ departure: 360, arrival: 510 }]);
    const back = decodeTravelRow(backRow?.data ?? new Uint8Array());
    // From Andermatt at 15:00; from Oberalppass at 14:00 with a change at Andermatt. Home
    // is the bus stop a 3-minute walk from Zürich HB: 17:03.
    expect(back.get("8501003")).toEqual([{ departure: 900, arrival: 1023 }]);
    expect(back.get("8501002")).toEqual([{ departure: 840, arrival: 1023 }]);

    // Legs for the stops whose fastest hubs include Zürich HB: Andermatt by train, the bus
    // stop on foot. Nothing leaves Oberalppass for Zürich HB by noon.
    const toHub = decodeTravelRow(toHubRow?.data ?? new Uint8Array());
    expect([...toHub.keys()].sort()).toEqual(["8500009", "8501003"]);
    expect(toHub.get("8501003")).toEqual([{ departure: 300, arrival: 420 }]);
    const fromHub = decodeTravelRow(fromHubRow?.data ?? new Uint8Array());
    expect(fromHub.get("8501003")).toEqual([{ departure: 1080, arrival: 1200 }]);
    // Every stop with legs, under its hubs, with the 7 minutes to change at Zürich HB.
    expect(catchmentsRow?.origin).toBe("");
    expect(decodeCatchments(catchmentsRow?.data ?? new Uint8Array())).toEqual(
      new Map([
        ["8500009", [{ id: "8503000", change: 7 }]],
        ["8501003", [{ id: "8503000", change: 7 }]],
      ]),
    );
    const size = (directions: string[]) =>
      rows.filter((r) => directions.includes(r.direction)).reduce((sum, r) => sum + r.data.length, 0);
    expect(result.bytes).toEqual({
      trailheads: size(["out", "back"]),
      legs: size(["to-hub", "from-hub", "catchments"]),
      bike: all.filter(isBike).reduce((sum, r) => sum + r.data.length, 0),
    });

    expect(await travelMeta(db)).toEqual({
      version: 1,
      computedAt: "2027-01-16T02:30:00.000Z",
      firstDate: "2027-01-16",
      lastDate: "2027-01-17",
    });
  });

  it("reads one date's journeys of the live version back", async () => {
    const meta = await travelMeta(db);
    const day = await loadTravelDay(db, meta?.version ?? 0, "8503000", "2027-01-16");
    const decode = (base64 = "") => decodeTravelRow(Buffer.from(base64, "base64"));
    expect(decode(day?.out).get("8501003")).toEqual([{ departure: 360, arrival: 480 }]);
    expect(decode(day?.back).get("8501002")).toEqual([{ departure: 840, arrival: 1023 }]);
    expect(await loadTravelDay(db, meta?.version ?? 0, "8503000", "2027-02-01")).toBeNull();
    expect(await loadTravelDay(db, 999, "8503000", "2027-01-16")).toBeNull();
  });

  it("reads one date's legs of a hub and the catchments back", async () => {
    const version = (await travelMeta(db))?.version ?? 0;
    const legs = await loadHubLegs(db, version, "8503000", "2027-01-16");
    const decode = (base64 = "") => Buffer.from(base64, "base64");
    expect(decodeTravelRow(decode(legs?.["to-hub"])).get("8501003")).toEqual([{ departure: 300, arrival: 420 }]);
    expect(decodeTravelRow(decode(legs?.["from-hub"])).get("8501003")).toEqual([{ departure: 1080, arrival: 1200 }]);
    const catchments = decodeCatchments(decode((await loadCatchments(db, version, "2027-01-16")) ?? ""));
    expect(catchments.get("8501003")).toEqual([{ id: "8503000", change: 7 }]);
    expect(await loadHubLegs(db, version, "8501003", "2027-01-16")).toBeNull();
    expect(await loadCatchments(db, version, "2027-02-01")).toBeNull();
  });

  /** Every row without a bike as "date direction first-last"; those with one follow the same versions. */
  const stored = async () =>
    (
      await db
        .select()
        .from(schema.travelRows)
        .where(sql`${schema.travelRows.direction} NOT LIKE 'bike-%'`)
        .orderBy(asc(schema.travelRows.serviceDate), asc(schema.travelRows.version), asc(schema.travelRows.direction))
    ).map((r) => `${r.serviceDate} ${r.direction} ${r.version}-${r.lastVersion}`);

  /** The out journeys to Andermatt on a date, in a version. */
  const toAndermatt = async (version: number, date: string) => {
    const day = await loadTravelDay(db, version, "8503000", date);
    return decodeTravelRow(Buffer.from(day?.out ?? "", "base64")).get("8501003");
  };

  /** FEED with the train out arriving at Andermatt five minutes later. */
  const later = () =>
    feedDir({
      ...FEED,
      "stop_times.txt": FEED["stop_times.txt"].map((line) =>
        line === stopTime(1) ? q("out", "08:05:00", "08:05:00", "ch:1:sloid:1003", "2", "0", "0") : line,
      ),
    });

  it("reuses the days whose inputs haven't changed, without storing them again", async () => {
    const second = await runTravelTimes(options("2027-01-17T02:30:00Z"));
    expect(second).toMatchObject({
      version: 2,
      computed: 0,
      reused: 2,
      reached: [{ origin: "8503000", out: null, back: null }],
    });
    expect((await travelMeta(db))?.version).toBe(2);
    // The version-1 rows now serve version 2 as well.
    expect(await stored()).toEqual([
      "2027-01-16 back 1-2",
      "2027-01-16 catchments 1-2",
      "2027-01-16 from-hub 1-2",
      "2027-01-16 out 1-2",
      "2027-01-16 to-hub 1-2",
      "2027-01-17 back 1-2",
      "2027-01-17 catchments 1-2",
      "2027-01-17 from-hub 1-2",
      "2027-01-17 out 1-2",
      "2027-01-17 to-hub 1-2",
    ]);
    expect(await loadTravelDay(db, 2, "8503000", "2027-01-16")).toEqual(
      await loadTravelDay(db, 1, "8503000", "2027-01-16"),
    );
  });

  it("computes the days whose inputs changed, keeping the previous night until the next run", async () => {
    const third = await runTravelTimes({ ...options("2027-01-17T03:30:00Z"), feedDir: later() });
    expect(third).toMatchObject({ version: 3, computed: 2, reused: 0 });
    expect(await toAndermatt(3, "2027-01-16")).toEqual([{ departure: 360, arrival: 485 }]);
    // Pages still on version 2 read the old journeys for a few minutes.
    expect(await toAndermatt(2, "2027-01-16")).toEqual([{ departure: 360, arrival: 480 }]);

    // A day later: the 17th is unchanged and reused, the 18th is new; the rows only version 2
    // read are gone.
    const fourth = await runTravelTimes({
      ...options("2027-01-18T02:30:00Z"),
      feedDir: later(),
      firstDate: "2027-01-17",
    });
    expect(fourth).toMatchObject({ version: 4, computed: 1, reused: 1 });
    // Out and back first, then the legs and catchments, which follow the same versions.
    expect((await stored()).filter((row) => / (out|back) /.test(row))).toEqual([
      "2027-01-16 back 3-3",
      "2027-01-16 out 3-3",
      "2027-01-17 back 3-4",
      "2027-01-17 out 3-4",
      "2027-01-18 back 4-4",
      "2027-01-18 out 4-4",
    ]);
    expect((await stored()).filter((row) => !/ (out|back) /.test(row))).toEqual([
      "2027-01-16 catchments 3-3",
      "2027-01-16 from-hub 3-3",
      "2027-01-16 to-hub 3-3",
      "2027-01-17 catchments 3-4",
      "2027-01-17 from-hub 3-4",
      "2027-01-17 to-hub 3-4",
      "2027-01-18 catchments 4-4",
      "2027-01-18 from-hub 4-4",
      "2027-01-18 to-hub 4-4",
    ]);
  });

  it("computes every day when asked to, and the days stored without a hash", async () => {
    const run = (full: boolean) =>
      runTravelTimes({ ...options("2027-01-18T03:30:00Z"), feedDir: later(), firstDate: "2027-01-17", full });
    expect(await run(true)).toMatchObject({ version: 5, computed: 2, reused: 0 });
    await db.update(schema.travelRows).set({ inputHash: null });
    expect(await run(false)).toMatchObject({ version: 6, computed: 2, reused: 0 });
  });

  it("fails without saving when the feed doesn't cover the dates", async () => {
    // Next year's feed before the timetable change: no service on any of the dates.
    await expect(runTravelTimes({ ...options("2027-01-18T02:30:00Z"), firstDate: "2028-01-15" })).rejects.toThrow(
      "No trips run on 2028-01-15",
    );
    // Trips run, but none reaches a trailhead from the origin.
    const noTrains = { ...FEED, "stop_times.txt": FEED["stop_times.txt"].filter((line) => !/"(out|back)"/.test(line)) };
    await expect(runTravelTimes({ ...options("2027-01-18T02:30:00Z"), feedDir: feedDir(noTrains) })).rejects.toThrow(
      "No trailhead is reachable from any origin on 2027-01-16",
    );
    expect((await travelMeta(db))?.version).toBe(6);
  });

  it("fails when an origin isn't in the feed", async () => {
    await expect(
      runTravelTimes({ ...options("2027-01-18T02:30:00Z"), origins: [{ id: "8500001", name: "Nowhere" }] }),
    ).rejects.toThrow("Nowhere (8500001) is not in the feed");
  });

  it("holds no connection while it computes: one for the trailheads, a new one to save", async () => {
    const events: string[] = [];
    await runTravelTimes({
      ...options("2027-01-18T02:30:00Z"),
      withDb: async (step) => {
        events.push("open");
        try {
          return await step(db);
        } finally {
          events.push("close");
        }
      },
      log: (line) => {
        if (line.endsWith(": computed") || line.endsWith(": reused")) {
          events.push("day");
        }
      },
    });
    expect(events).toEqual(["open", "close", "day", "day", "open", "close"]);
  });

  it("stores a hub that reaches no trailhead, as long as another one does", async () => {
    // Nothing leaves Gütsch: the lift only goes up.
    const gutsch = { id: "8501004", name: "Gütsch" };
    const result = await runTravelTimes({
      ...options("2027-01-18T02:30:00Z"),
      origins: [{ id: "8503000", name: "Zürich HB" }, gutsch],
    });
    expect(result.reached).toEqual([
      { origin: "8503000", out: 2, back: 2 },
      { origin: "8501004", out: 0, back: 0 },
    ]);
  });

  it("computes only the way home from a stop right at a waypoint on the way", async () => {
    const id = "8501005";
    await db.insert(schema.stops).values({ id, name: "Maighels", position: { x: 8.69, y: 46.62 } });
    const at = (distance: number) =>
      db.execute(sql`UPDATE nodes SET stop_id = ${id}, stop_distance_m = ${distance} WHERE id =
        (SELECT min(node_id) FROM leg_points JOIN legs ON legs.id = leg_id WHERE activity = 'skitouring')`);
    const withStop = feedDir({
      ...FEED,
      "stops.txt": [...FEED["stops.txt"], q("ch:1:sloid:1005", "Maighels", "46.62", "8.69", "", "", "", "", id)],
      "trips.txt": [...FEED["trips.txt"], q("r", "TA", "hut", "", "", "", "", "", "")],
      "stop_times.txt": [
        ...FEED["stop_times.txt"],
        q("hut", "07:45:00", "07:45:00", "ch:1:sloid:3000:1:1", "1", "0", "0"),
        q("hut", "13:00:00", "13:00:00", "ch:1:sloid:1005", "2", "0", "0"),
        q("hut", "14:45:00", "14:45:00", "ch:1:sloid:1003", "3", "0", "0"),
      ],
    });
    const run = () => runTravelTimes({ ...options("2027-01-18T02:30:00Z"), feedDir: withStop });
    await at(201);
    expect(await run()).toMatchObject({ trailheads: 3, onTheWay: 0 });
    await at(200);
    const { version, onTheWay } = await run();
    expect(onTheWay).toBe(1);
    const day = await loadTravelDay(db, version, "8503000", "2027-01-16");
    const decode = (base64 = "") => decodeTravelRow(Buffer.from(base64, "base64"));
    expect(decode(day?.back).get(id)).toEqual([{ departure: 780, arrival: 1023 }]);
    expect(decode(day?.out).has(id)).toBe(false);
  });

  it("stores the journeys with a bike of bike tours: the trips that take one, with their notes", async () => {
    await db.execute(sql`UPDATE legs SET activity = 'mountain_biking' WHERE activity = 'skitouring'`);
    const withCodes = feedDir({
      ...FEED,
      "trips.txt": [
        q("r", "TA", "out", "", "", "", "", "", "2 VN"),
        q("bus", "TA", "slow", "", "", "", "", "", "NF"),
        q("r", "TA", "pass", "", "", "", "", "", ""),
        q("r", "TA", "back", "", "", "", "", "", "VR"),
      ],
      "frequencies.txt": [],
      "stop_times.txt": [
        ...FEED["stop_times.txt"].filter((line) => /"(out|pass|back)"/.test(line)),
        q("slow", "05:30:00", "05:30:00", "ch:1:sloid:3000:1:1", "1", "0", "0"),
        q("slow", "08:10:00", "08:10:00", "ch:1:sloid:1003", "2", "0", "0"),
      ],
    });
    const { version } = await runTravelTimes({ ...options("2027-01-18T02:30:00Z"), feedDir: withCodes });
    const rows = await db
      .select()
      .from(schema.travelRows)
      .where(sql`version = ${version} AND service_date = '2027-01-16' AND origin = '8503000'`);
    const data = (direction: string) => rows.find((r) => r.direction === direction)?.data ?? new Uint8Array();
    const normal = (direction: string) => decodeTravelRow(data(direction));
    const bike = (direction: string) => decodeBikeRow(data(`bike-${direction}`), normal(direction));
    // The 06:00 train takes no bikes; the PostBus before it does if there is space.
    expect(normal("out").get("8501003")).toEqual([{ departure: 360, arrival: 480 }]);
    expect(bike("out")).toEqual(new Map([["8501003", [{ departure: 330, arrival: 490, notes: 1 }]]]));
    // Back, the train from Andermatt may need a reservation, the one before it says nothing.
    expect(bike("back").get("8501002")).toEqual([{ departure: 840, arrival: 1023, notes: 4 }]);
    expect(bike("to-hub")).toEqual(normal("to-hub"));
  });

  it("stores no journeys with a bike once the feed has no marks", async () => {
    const unmarked = feedDir({ ...FEED, "trips.txt": FEED["trips.txt"].map((line) => line.replace('"VN"', '""')) });
    const result = await runTravelTimes({ ...options("2027-01-18T02:30:00Z"), feedDir: unmarked });
    expect(result).toMatchObject({ hasBikeMarks: false, computed: 2, bytes: { bike: 0 } });
    const rows = await db
      .select({ direction: schema.travelRows.direction })
      .from(schema.travelRows)
      .where(sql`version = ${result.version}`);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => row.direction.startsWith("bike-"))).toEqual([]);
  });

  it("fails on a trip of an unknown route", async () => {
    const unknown = { ...FEED, "routes.txt": [] };
    await expect(loadFeed(feedDir(unknown), ["20270116"])).rejects.toThrow("unknown route r");
  });
});

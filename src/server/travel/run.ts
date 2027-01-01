import "server-only";
import { travelsWithBike } from "@/lib/activities";
import { ACTIVITIES } from "@/lib/tour-search";
import { encodeBikeRow } from "@/lib/travel/bike-rows";
import { dayConnections, serviceDays } from "@/lib/travel/gtfs";
import { HUBS_PER_STOP, hubLegs } from "@/lib/travel/hubs";
import type { Catchments } from "@/lib/travel/join";
import { outboundProfile, returnProfile, type Profile } from "@/lib/travel/profile";
import type { TravelStop } from "@/lib/travel/stop";
import { encodeTravelRow, type TravelRow } from "@/lib/travel/rows";
import { buildTimetable } from "@/lib/travel/timetable";
import { BACK_WINDOW, FROM_HUB_WINDOW, OUT_WINDOW, TO_HUB_WINDOW } from "@/lib/travel/windows";
import type { WithDb } from "@/server/db/client";
import { loadFeed } from "./feed";
import { encodeCatchments } from "./catchments";
import { dayInputHash, originInputHash } from "./inputs";
import {
  CATCHMENTS_ORIGIN,
  inputHashes,
  saveTravelRows,
  trailheadStops,
  travelMeta,
  type ReusedDay,
  type TravelRowRecord,
  waypointStops,
} from "./store";

/**
 * The nightly travel-time run (see docs/ARCHITECTURE.md, "Travel times"): for each origin
 * and each of the next days, the journeys to and from every trailhead stop, those back from the stops on the way, and the legs
 * between the origin and the stops of its catchment (`src/lib/travel/hubs.ts`). For tours with a
 * bike, the same again on the trips that take one.
 */

/**
 * Raise when `profile.ts`, `timetable.ts`, `scan.ts` or `rows.ts` give other rows for the
 * same inputs, or a day gets other rows: no stored day is reused then, and every day is
 * computed again. 4: each day also stores the journeys with a bike.
 */
const TRAVEL_ALGORITHM = 4;
const SETTINGS = {
  algorithm: TRAVEL_ALGORITHM,
  out: OUT_WINDOW,
  back: BACK_WINDOW,
  toHub: TO_HUB_WINDOW,
  fromHub: FROM_HUB_WINDOW,
  hubsPerStop: HUBS_PER_STOP,
};

const BIKE_ACTIVITIES = ACTIVITIES.filter(travelsWithBike);

/** Swiss stop numbers start with 85: only stops in Switzerland can be a home. */
const SWISS_STOP = /^85/;

export interface TravelOptions {
  withDb: WithDb;
  /** Folder of the unzipped GTFS feed. */
  feedDir: string;
  /** The hubs: every stop's legs go to the few of them it reaches fastest. */
  origins: readonly TravelStop[];
  /** First date, YYYY-MM-DD (Swiss time). */
  firstDate: string;
  days: number;
  /** Compute every day, also those whose inputs haven't changed since the live version. */
  full?: boolean;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface TravelResult {
  version: number;
  trailheads: number;
  /** Stops on the way of a tour that are no trailhead. */
  onTheWay: number;
  /** Per origin, stops reached on the first date, there and back; null when that day was reused. */
  reached: { origin: string; out: number | null; back: number | null }[];
  /** Origin days computed, and reused from the live version because their inputs are unchanged. */
  computed: number;
  reused: number;
  /** Bytes of the rows computed: journeys to and from trailheads and stops on the way, and legs between stops and hubs (with the catchments); `bike`: both with a bike. */
  bytes: { trailheads: number; legs: number; bike: number };
  /** False when the feed marks no trip as without bikes: then no journeys with a bike are stored. */
  hasBikeMarks: boolean;
}

function toRow(profile: Profile, stops: readonly string[]): TravelRow {
  return new Map([...profile].map(([stop, journeys]) => [stops[stop] ?? "", journeys]));
}

export async function runTravelTimes({
  withDb,
  feedDir,
  origins,
  firstDate,
  days,
  full = false,
  now = () => new Date(),
  log = () => {},
}: TravelOptions): Promise<TravelResult> {
  const dates = serviceDays(new Date(`${firstDate}T00:00:00Z`), days);
  const { feed, hasBikeMarks, stopIndex, changeMinutes, footpaths } = await loadFeed(feedDir, dates);
  log(`Feed: ${feed.tripDays.length} trips, ${feed.callStop.length} stop times, ${footpaths.length} walks`);

  // A feed that doesn't cover the dates (e.g. next year's before the timetable change)
  // would replace good travel times with empty ones: fail instead, keeping the old version.
  if (feed.tripDays.length === 0) {
    throw new Error(`No trips run on ${firstDate} or the following days: wrong feed?`);
  }
  // The live version's hashes are read now and its rows extended when saving: runs never
  // overlap (the workflow's concurrency group), so the live version stays the same meanwhile.
  const { trailheadIds, onTheWayIds, bikeTrailheadIds, bikeOnTheWayIds, liveHashes } = await withDb(async (db) => {
    const live = full ? null : await travelMeta(db);
    // Only the tour types the search offers; the others join with their filters.
    const trailheadIds = (await trailheadStops(db, ACTIVITIES)).filter((id) => stopIndex.has(id));
    const known = new Set(trailheadIds);
    const bikeTrailheadIds = (await trailheadStops(db, BIKE_ACTIVITIES)).filter((id) => stopIndex.has(id));
    const knownWithBike = new Set(bikeTrailheadIds);
    return {
      trailheadIds,
      onTheWayIds: (await waypointStops(db, ACTIVITIES)).filter((id) => stopIndex.has(id) && !known.has(id)),
      bikeTrailheadIds,
      bikeOnTheWayIds: (await waypointStops(db, BIKE_ACTIVITIES)).filter(
        (id) => stopIndex.has(id) && !knownWithBike.has(id),
      ),
      liveHashes: live ? await inputHashes(db, live.version) : new Map<string, string>(),
    };
  });
  const indexOf = (id: string) => stopIndex.get(id) ?? -1;
  const trailheads = trailheadIds.map(indexOf);
  const homeward = [...trailheads, ...onTheWayIds.map(indexOf)];
  const bikeTrailheads = bikeTrailheadIds.map(indexOf);
  const bikeHomeward = [...bikeTrailheads, ...bikeOnTheWayIds.map(indexOf)];
  const hubs = origins.map((origin) => {
    const index = stopIndex.get(origin.id);
    if (index === undefined) {
      throw new Error(`Origin ${origin.name} (${origin.id}) is not in the feed`);
    }
    return { origin, index };
  });
  const homes = feed.stops.flatMap((id, index) => (SWISS_STOP.test(id) ? [index] : []));
  const settings = { ...SETTINGS, origins: origins.map((origin) => origin.id) };
  const rows: TravelRowRecord[] = [];
  const reused: ReusedDay[] = [];
  const reached: TravelResult["reached"] = [];
  const bytes = { trailheads: 0, legs: 0, bike: 0 };
  let computed = 0;
  /** Days reused whole: their catchments row is in `reused` too, but isn't an origin day. */
  let reusedDays = 0;
  type Direction = "out" | "back" | "to-hub" | "from-hub";
  /** Stores an origin's journeys in one direction, without and with a bike. */
  const add = (
    row: Omit<TravelRowRecord, "data" | "direction">,
    direction: Direction,
    kind: "trailheads" | "legs",
    profile: Profile,
    bikeProfile: Profile,
  ) => {
    const normal = toRow(profile, feed.stops);
    const data = encodeTravelRow(normal);
    bytes[kind] += data.length;
    rows.push({ ...row, direction, data });
    // Without the marks, every train would seem to take bikes: no journeys with a bike are better than wrong ones.
    if (hasBikeMarks) {
      const bikeData = encodeBikeRow(toRow(bikeProfile, feed.stops), normal);
      bytes.bike += bikeData.length;
      rows.push({ ...row, direction: `bike-${direction}`, data: bikeData });
    }
  };
  for (let day = 1; day <= days; day++) {
    const timetable = (withBike: boolean) =>
      buildTimetable({
        stopCount: feed.stops.length,
        connections: dayConnections(feed, day, withBike),
        footpaths,
        changeMinutes,
      });
    const tt = timetable(false);
    const bikeTt = timetable(true);
    const date = dates[day] ?? "";
    const serviceDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    const dayHash = dayInputHash({
      timetable: tt,
      bikeTimetable: bikeTt,
      stops: feed.stops,
      trailheads: trailheadIds,
      onTheWay: onTheWayIds,
      bikeStops: [...bikeTrailheadIds, ...bikeOnTheWayIds],
      settings: { ...settings, hasBikeMarks },
    });
    const dayHubs = hubs.map((hub) => ({ ...hub, inputHash: originInputHash(dayHash, hub.origin.id) }));
    // Every hub's legs depend on all hubs (the catchments): a day is reused or computed whole.
    if (dayHubs.every((hub) => liveHashes.get(`${hub.origin.id}|${serviceDate}`) === hub.inputHash)) {
      reused.push({ origin: CATCHMENTS_ORIGIN, serviceDate });
      reusedDays++;
      for (const { origin } of dayHubs) {
        reused.push({ origin: origin.id, serviceDate });
        if (day === 1) {
          reached.push({ origin: origin.id, out: null, back: null });
        }
      }
      log(`${serviceDate}: reused`);
      continue;
    }
    const windows = { toHub: TO_HUB_WINDOW, fromHub: FROM_HUB_WINDOW };
    const catchments: Catchments = new Map();
    for (const { origin, index, inputHash, toHub, fromHub } of hubLegs(tt, dayHubs, homes, windows, HUBS_PER_STOP)) {
      const hub = { id: origin.id, change: tt.change[index] ?? 0 };
      for (const stop of toHub.keys()) {
        const id = feed.stops[stop] ?? "";
        catchments.set(id, [...(catchments.get(id) ?? []), hub]);
      }
      const out = outboundProfile(tt, index, OUT_WINDOW, trailheads);
      const back = returnProfile(tt, index, BACK_WINDOW, homeward);
      const row = { origin: origin.id, serviceDate, inputHash };
      // The same legs as without a bike: one list of catchments serves both.
      const legStops = [...toHub.keys()];
      add(row, "out", "trailheads", out, outboundProfile(bikeTt, index, OUT_WINDOW, bikeTrailheads));
      add(row, "back", "trailheads", back, returnProfile(bikeTt, index, BACK_WINDOW, bikeHomeward));
      add(row, "to-hub", "legs", toHub, returnProfile(bikeTt, index, TO_HUB_WINDOW, legStops));
      add(row, "from-hub", "legs", fromHub, outboundProfile(bikeTt, index, FROM_HUB_WINDOW, legStops));
      if (day === 1) {
        reached.push({ origin: origin.id, out: out.size, back: back.size });
      }
      computed++;
    }
    const data = encodeCatchments(catchments);
    bytes.legs += data.length;
    rows.push({ origin: CATCHMENTS_ORIGIN, serviceDate, direction: "catchments", data });
    // A small hub may reach no trailhead on some day; no hub reaching one means a wrong feed.
    if (day === 1 && trailheads.length > 0 && reached.every((r) => r.out === 0 || r.back === 0)) {
      throw new Error(`No trailhead is reachable from any origin on ${serviceDate}: wrong feed?`);
    }
    log(`${serviceDate}: computed`);
  }
  const last = dates.at(-1) ?? "";
  const version = await withDb((db) =>
    saveTravelRows(
      db,
      rows,
      { firstDate, lastDate: `${last.slice(0, 4)}-${last.slice(4, 6)}-${last.slice(6, 8)}` },
      now(),
      reused,
    ),
  );
  return {
    version,
    trailheads: trailheads.length,
    onTheWay: onTheWayIds.length,
    reached,
    computed,
    reused: reused.length - reusedDays,
    bytes,
    hasBikeMarks,
  };
}

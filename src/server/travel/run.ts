import "server-only";
import { ACTIVITY_PROFILES, isByBike } from "@/lib/activities";
import { ACTIVITIES } from "@/lib/tour-search";
import { dayConnections, NO_BIKES, serviceDays } from "@/lib/travel/gtfs";
import { HUBS_PER_STOP, hubLegs } from "@/lib/travel/hubs";
import type { Catchments } from "@/lib/travel/join";
import { outboundProfile, returnProfile, type Profile } from "@/lib/travel/profile";
import type { TravelStop } from "@/lib/travel/stop";
import { encodeTravelRow, type TravelRow } from "@/lib/travel/rows";
import { buildTimetable } from "@/lib/travel/timetable";
import { BACK_WINDOW, FROM_HUB_WINDOW, OUT_WINDOW, TO_HUB_WINDOW } from "@/lib/travel/windows";
import type { TourActivity } from "@/lib/tours/tour";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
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
  type TravelKind,
  type TravelRowRecord,
  waypointStops,
} from "./store";

/**
 * The nightly travel-time run (see docs/ARCHITECTURE.md, "Travel times"): for each origin
 * and each of the next days, the journeys to and from every trailhead stop, those back from the stops on the way, and the legs
 * between the origin and the stops of its catchment (`src/lib/travel/hubs.ts`). Then the same for the tours by bike,
 * with the trips that take one.
 */

/**
 * Raise when `profile.ts`, `timetable.ts`, `scan.ts` or `rows.ts` give other rows for the
 * same inputs, or a day gets other rows: no stored day is reused then, and every day is
 * computed again. 3: each day also stores its catchments. 4: and the
 * journeys with a bike.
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
  /** Bytes of the rows computed: journeys to and from trailheads and stops on the way, and legs between stops and hubs (with the catchments). */
  bytes: { trailheads: number; legs: number };
  /** False when the feed no longer names any trip without bikes: no journeys with a bike are stored then. */
  withBikes: boolean;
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
  const { feed, stopIndex, changeMinutes, footpaths } = await loadFeed(feedDir, dates);
  log(`Feed: ${feed.tripDays.length} trips, ${feed.callStop.length} stop times, ${footpaths.length} walks`);

  // A feed that doesn't cover the dates (e.g. next year's before the timetable change)
  // would replace good travel times with empty ones: fail instead, keeping the old version.
  if (feed.tripDays.length === 0) {
    throw new Error(`No trips run on ${firstDate} or the following days: wrong feed?`);
  }
  // The live version's hashes are read now and its rows extended when saving: runs never
  // overlap (the workflow's concurrency group), so the live version stays the same meanwhile.
  const stopsOf = async (db: Db, activities: readonly TourActivity[]) => {
    const trailheadIds = (await trailheadStops(db, activities)).filter((id) => stopIndex.has(id));
    const known = new Set(trailheadIds);
    const onTheWayIds = (await waypointStops(db, activities)).filter((id) => stopIndex.has(id) && !known.has(id));
    const trailheads = trailheadIds.map((id) => stopIndex.get(id) ?? -1);
    return {
      trailheadIds,
      onTheWayIds,
      trailheads,
      homeward: [...trailheads, ...onTheWayIds.map((id) => stopIndex.get(id) ?? -1)],
    };
  };
  // The codes are in a column GTFS doesn't know: without them every trip would seem to take bikes.
  const withBikes = feed.tripBikes.includes(NO_BIKES);
  const { kinds, liveHashes } = await withDb(async (db) => {
    const live = full ? null : await travelMeta(db);
    // Only the tour types the search offers; the others join with their filters.
    const all = { kind: "" as TravelKind, ...(await stopsOf(db, ACTIVITIES)) };
    const byBike = ACTIVITIES.filter((activity) => isByBike(ACTIVITY_PROFILES[activity]));
    return {
      kinds: [all, ...(withBikes ? [{ kind: "bike-" as TravelKind, ...(await stopsOf(db, byBike)) }] : [])] as const,
      liveHashes: live ? await inputHashes(db, live.version) : new Map<string, string>(),
    };
  });
  const [{ trailheads, onTheWayIds }] = kinds;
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
  const bytes = { trailheads: 0, legs: 0 };
  let computed = 0;
  /** Days reused whole: their catchments row is in `reused` too, but isn't an origin day. */
  let reusedDays = 0;
  const add = (row: Omit<TravelRowRecord, "data">, profile: Profile, size: keyof typeof bytes) => {
    const data = encodeTravelRow(toRow(profile, feed.stops), row.direction.startsWith("bike-") ? 3 : 2);
    bytes[size] += data.length;
    rows.push({ ...row, data });
  };
  for (let day = 1; day <= days; day++) {
    const date = dates[day] ?? "";
    const serviceDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    const inputs = kinds.map((stops) => ({
      ...stops,
      tt: buildTimetable({
        stopCount: feed.stops.length,
        connections: dayConnections(feed, day, stops.kind === "bike-"),
        footpaths,
        changeMinutes,
      }),
    }));
    const dayHash = inputs
      .map(({ tt, trailheadIds, onTheWayIds }) =>
        dayInputHash({
          timetable: tt,
          stops: feed.stops,
          trailheads: trailheadIds,
          onTheWay: onTheWayIds,
          settings,
        }),
      )
      .join("|");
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
    for (const { kind, tt, trailheads, homeward } of inputs) {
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
        add({ ...row, direction: `${kind}out` }, out, "trailheads");
        add({ ...row, direction: `${kind}back` }, back, "trailheads");
        add({ ...row, direction: `${kind}to-hub` }, toHub, "legs");
        add({ ...row, direction: `${kind}from-hub` }, fromHub, "legs");
        if (kind === "") {
          computed++;
          if (day === 1) {
            reached.push({ origin: origin.id, out: out.size, back: back.size });
          }
        }
      }
      const data = encodeCatchments(catchments);
      bytes.legs += data.length;
      rows.push({ origin: CATCHMENTS_ORIGIN, serviceDate, direction: `${kind}catchments`, data });
    }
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
    withBikes,
  };
}

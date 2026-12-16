import "server-only";
import { dayConnections, serviceDays } from "@/lib/travel/gtfs";
import type { TravelStop } from "@/lib/travel/stop";
import { outboundProfile, returnProfile, type Profile } from "@/lib/travel/profile";
import { encodeTravelRow, type TravelRow } from "@/lib/travel/rows";
import { buildTimetable } from "@/lib/travel/timetable";
import type { WithDb } from "@/server/db/client";
import { loadFeed } from "./feed";
import { dayInputHash, originInputHash } from "./inputs";
import { inputHashes, saveTravelRows, trailheadStops, travelMeta, type ReusedDay, type TravelRowRecord } from "./store";

/**
 * The nightly travel-time run (see docs/ARCHITECTURE.md, "Travel times"): for each origin
 * and each of the next days, the journeys to and from every trailhead stop.
 */

/** Leaving home from 04:00 to 12:00; getting home from 10:00 to 01:00 the next night. */
const OUT_WINDOW = { from: 4 * 60, to: 12 * 60 };
const BACK_WINDOW = { from: 10 * 60, to: 25 * 60 };

/**
 * Raise when `profile.ts`, `timetable.ts`, `scan.ts` or `rows.ts` give other rows for the
 * same inputs: no stored day is reused then, and every day is computed again.
 */
const TRAVEL_ALGORITHM = 1;
const SETTINGS = { algorithm: TRAVEL_ALGORITHM, out: OUT_WINDOW, back: BACK_WINDOW };

export interface TravelOptions {
  withDb: WithDb;
  /** Folder of the unzipped GTFS feed. */
  feedDir: string;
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
  /** Per origin, trailhead stops reached on the first date, there and back; null when that day was reused. */
  reached: { origin: string; out: number | null; back: number | null }[];
  /** Origin days computed, and reused from the live version because their inputs are unchanged. */
  computed: number;
  reused: number;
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
  const { trailheadIds, liveHashes } = await withDb(async (db) => {
    const live = full ? null : await travelMeta(db);
    return {
      trailheadIds: (await trailheadStops(db)).filter((id) => stopIndex.has(id)),
      liveHashes: live ? await inputHashes(db, live.version) : new Map<string, string>(),
    };
  });
  const trailheads = trailheadIds.map((id) => stopIndex.get(id) ?? -1);
  const rows: TravelRowRecord[] = [];
  const reused: ReusedDay[] = [];
  const reached: TravelResult["reached"] = [];
  for (let day = 1; day <= days; day++) {
    const tt = buildTimetable({
      stopCount: feed.stops.length,
      connections: dayConnections(feed, day),
      footpaths,
      changeMinutes,
    });
    const date = dates[day] ?? "";
    const serviceDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    const dayHash = dayInputHash({ timetable: tt, stops: feed.stops, trailheads: trailheadIds, settings: SETTINGS });
    for (const origin of origins) {
      const index = stopIndex.get(origin.id);
      if (index === undefined) {
        throw new Error(`Origin ${origin.name} (${origin.id}) is not in the feed`);
      }
      const inputHash = originInputHash(dayHash, origin.id);
      if (liveHashes.get(`${origin.id}|${serviceDate}`) === inputHash) {
        reused.push({ origin: origin.id, serviceDate });
        if (day === 1) {
          reached.push({ origin: origin.id, out: null, back: null });
        }
        continue;
      }
      const out = outboundProfile(tt, index, OUT_WINDOW, trailheads);
      const back = returnProfile(tt, index, BACK_WINDOW, trailheads);
      rows.push(
        { origin: origin.id, serviceDate, direction: "out", data: encodeTravelRow(toRow(out, feed.stops)), inputHash },
        {
          origin: origin.id,
          serviceDate,
          direction: "back",
          data: encodeTravelRow(toRow(back, feed.stops)),
          inputHash,
        },
      );
      if (day === 1) {
        if (trailheads.length > 0 && (out.size === 0 || back.size === 0)) {
          throw new Error(`From ${origin.name}, no trailhead is reachable on ${serviceDate}: wrong feed?`);
        }
        reached.push({ origin: origin.id, out: out.size, back: back.size });
      }
    }
    log(`${serviceDate}: done`);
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
  return { version, trailheads: trailheads.length, reached, computed: rows.length / 2, reused: reused.length };
}

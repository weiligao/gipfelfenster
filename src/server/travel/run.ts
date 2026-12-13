import "server-only";
import { dayConnections, serviceDays } from "@/lib/travel/gtfs";
import type { LinkStop } from "@/lib/travel/sbb-link";
import { outboundProfile, returnProfile, type Profile } from "@/lib/travel/profile";
import { encodeTravelRow, type TravelRow } from "@/lib/travel/rows";
import { buildTimetable } from "@/lib/travel/timetable";
import type { Db } from "@/server/db/query";
import { loadFeed } from "./feed";
import { saveTravelRows, trailheadStops, type TravelRowRecord } from "./store";

/**
 * The nightly travel-time run (see docs/ARCHITECTURE.md, "Travel times"): for each origin
 * and each of the next days, the journeys to and from every trailhead stop.
 */

/** Leaving home from 04:00 to 12:00; getting home from 10:00 to 01:00 the next night. */
const OUT_WINDOW = { from: 4 * 60, to: 12 * 60 };
const BACK_WINDOW = { from: 10 * 60, to: 25 * 60 };

/**
 * Runs `step` on a database connection that is open only while it runs. The job reads the
 * trailheads, computes for minutes, then saves: holding one connection across that idle
 * stretch fails, because Neon suspends an idle compute after 5 minutes and drops it.
 */
export type WithDb = <T>(step: (db: Db) => Promise<T>) => Promise<T>;

export interface TravelOptions {
  withDb: WithDb;
  /** Folder of the unzipped GTFS feed. */
  feedDir: string;
  origins: readonly LinkStop[];
  /** First date, YYYY-MM-DD (Swiss time). */
  firstDate: string;
  days: number;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface TravelResult {
  version: number;
  trailheads: number;
  /** Per origin, trailhead stops reached on the first date, there and back. */
  reached: { origin: string; out: number; back: number }[];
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
  const trailheads = (await withDb(trailheadStops)).flatMap((id) => stopIndex.get(id) ?? []);
  const rows: TravelRowRecord[] = [];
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
    for (const origin of origins) {
      const index = stopIndex.get(origin.id);
      if (index === undefined) {
        throw new Error(`Origin ${origin.name} (${origin.id}) is not in the feed`);
      }
      const out = outboundProfile(tt, index, OUT_WINDOW, trailheads);
      const back = returnProfile(tt, index, BACK_WINDOW, trailheads);
      rows.push(
        { origin: origin.id, serviceDate, direction: "out", data: encodeTravelRow(toRow(out, feed.stops)) },
        { origin: origin.id, serviceDate, direction: "back", data: encodeTravelRow(toRow(back, feed.stops)) },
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
    ),
  );
  return { version, trailheads: trailheads.length, reached };
}

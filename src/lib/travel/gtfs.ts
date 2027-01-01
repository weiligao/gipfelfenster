/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds in hot loops; `?? 0` would only hide bugs. */
/**
 * Turns the Swiss GTFS feed into one day's connections for the scans in `scan.ts`.
 * `src/server/travel/feed.ts` streams the files into a `CompactFeed`; this module holds the
 * rules: which services run on which dates, and how trips become connections.
 *
 * Days are numbered from 0, the day before the first date computed: trips that started the
 * evening before and run past midnight (times like 24:20) count on the next day.
 */
import { NO_BIKES } from "./bike";
import type { Connection } from "./timetable";

/** "25:30:00" → 1530 minutes after midnight of the service day. */
export function parseGtfsTime(value: string): number {
  const [h, m] = value.split(":");
  const minutes = Number(h) * 60 + Number(m);
  if (!Number.isInteger(minutes)) {
    throw new Error(`Not a GTFS time: ${value}`);
  }
  return minutes;
}

/** "20270116" for 2027-01-16. */
function gtfsDate(date: Date): string {
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

/** The day before `first`, then `count` dates from `first`, as GTFS dates (YYYYMMDD). */
export function serviceDays(first: Date, count: number): string[] {
  return Array.from({ length: count + 1 }, (_, i) => gtfsDate(new Date(first.getTime() + (i - 1) * 86_400_000)));
}

export interface CalendarRow {
  serviceId: string;
  /** Monday first, as in calendar.txt. */
  weekdays: boolean[];
  start: string;
  end: string;
}

export interface CalendarDateRow {
  serviceId: string;
  date: string;
  /** 1 adds the date, 2 removes it. */
  exception: number;
}

/** Per service, a bit mask of the days it runs (bit i = `days[i]`). Services that never run are left out. */
export function activeServices(
  calendar: Iterable<CalendarRow>,
  calendarDates: Iterable<CalendarDateRow>,
  days: readonly string[],
): Map<string, number> {
  const weekday = days.map((day) => {
    const date = new Date(`${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T12:00:00Z`);
    return (date.getUTCDay() + 6) % 7;
  });
  const masks = new Map<string, number>();
  for (const row of calendar) {
    let mask = 0;
    days.forEach((day, i) => {
      if (day >= row.start && day <= row.end && row.weekdays[weekday[i]!]) {
        mask |= 1 << i;
      }
    });
    masks.set(row.serviceId, mask);
  }
  const index = new Map(days.map((day, i) => [day, i]));
  for (const row of calendarDates) {
    const i = index.get(row.date);
    if (i === undefined) {
      continue;
    }
    const mask = masks.get(row.serviceId) ?? 0;
    masks.set(row.serviceId, row.exception === 1 ? mask | (1 << i) : mask & ~(1 << i));
  }
  for (const [service, mask] of masks) {
    if (mask === 0) {
      masks.delete(service);
    }
  }
  return masks;
}

/** A trip that repeats every `headway` minutes from `start` to `end` (frequencies.txt). */
export interface Frequency {
  start: number;
  end: number;
  headway: number;
}

/** Stop times of the trips that run on at least one day, as flat arrays. */
export interface CompactFeed {
  /** Swiss stop number per stop index. */
  stops: string[];
  /** Per trip, the days it runs on (bit mask, as `activeServices`). */
  tripDays: Uint32Array;
  /** Per day, every trip's notes on taking a bike, or `NO_BIKES` (`bike.ts`). */
  tripBikes: Uint8Array[];
  /** Per trip, the index of its first call; one extra entry closes the last trip. */
  tripStart: Int32Array;
  callStop: Int32Array;
  callArrival: Int32Array;
  callDeparture: Int32Array;
  /** Bit 1: no boarding; bit 2: no getting off. */
  callFlags: Uint8Array;
  /** Trips whose times are a template, repeated as frequencies.txt says. */
  frequencies: Map<number, Frequency[]>;
}

export const NO_BOARDING = 1;
export const NO_ALIGHTING = 2;

/**
 * The connections running on `day` (index into the days of the feed's masks). With a bike, only
 * those that take one, with their notes.
 */
export function dayConnections(feed: CompactFeed, day: number, withBike = false): Connection[] {
  const connections: Connection[] = [];
  let tripNumber = 0;
  const addTrip = (trip: number, shift: number, notes: number | undefined): void => {
    const number = tripNumber++;
    for (let call = feed.tripStart[trip]!; call < feed.tripStart[trip + 1]! - 1; call++) {
      const departure = feed.callDeparture[call]! + shift;
      if (departure < 0) {
        continue;
      }
      connections.push({
        from: feed.callStop[call]!,
        to: feed.callStop[call + 1]!,
        departure,
        arrival: feed.callArrival[call + 1]! + shift,
        trip: number,
        board: (feed.callFlags[call]! & NO_BOARDING) === 0,
        alight: (feed.callFlags[call + 1]! & NO_ALIGHTING) === 0,
        notes,
      });
    }
  };
  for (let trip = 0; trip < feed.tripDays.length; trip++) {
    const days = feed.tripDays[trip]!;
    const shifts = [...((days >> day) & 1 ? [0] : []), ...(day > 0 && (days >> (day - 1)) & 1 ? [-1440] : [])];
    const repeats = feed.frequencies.get(trip);
    for (const shift of shifts) {
      // A trip of the night before has that day's rules.
      const notes = withBike ? feed.tripBikes[shift === 0 ? day : day - 1]![trip]! : undefined;
      if (notes === NO_BIKES) {
        continue;
      }
      if (!repeats) {
        addTrip(trip, shift, notes);
        continue;
      }
      const first = feed.callDeparture[feed.tripStart[trip]!]!;
      for (const { start, end, headway } of repeats) {
        for (let at = start; at < end; at += headway) {
          addTrip(trip, shift + at - first, notes);
        }
      }
    }
  }
  return connections;
}

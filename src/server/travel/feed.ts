/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds in hot loops; `?? 0` would only hide bugs. */
import "server-only";
import { createReadStream } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { splitCsvLine } from "@/lib/csv";
import { NO_BIKES, bikeRule, type BikeTrip } from "@/lib/travel/bike";
import {
  NO_ALIGHTING,
  NO_BOARDING,
  activeServices,
  parseGtfsTime,
  type CalendarDateRow,
  type CalendarRow,
  type CompactFeed,
  type Frequency,
} from "@/lib/travel/gtfs";

/**
 * Streams the unzipped Swiss GTFS feed (a folder of .txt files) into a `CompactFeed` and
 * the walking transfers. Only trips that run on one of `days` are kept, so the 1.6 GB
 * `stop_times.txt` fits in memory as flat arrays.
 */

/** One CSV row: the value of a column, "" when missing. */
type Row = (column: string) => string;

/** Rows of one CSV file, read by column name. */
export async function* rows(dir: string, file: string): AsyncGenerator<Row> {
  const lines = createInterface({ input: createReadStream(join(dir, file)), crlfDelay: Infinity });
  let header: Map<string, number> | null = null;
  for await (const line of lines) {
    if (header === null) {
      header = new Map(splitCsvLine(line.replace(/^\uFEFF/, "")).map((name, i) => [name, i]));
      continue;
    }
    if (!line) {
      continue;
    }
    const fields = splitCsvLine(line);
    const index = header;
    yield (column) => fields[index.get(column) ?? -1] ?? "";
  }
}

/** An Int32Array that grows as values are pushed. */
class IntList {
  values = new Int32Array(1 << 20);
  length = 0;
  push(value: number): void {
    if (this.length === this.values.length) {
      const bigger = new Int32Array(this.values.length * 2);
      bigger.set(this.values);
      this.values = bigger;
    }
    this.values[this.length++] = value;
  }
  toArray(): Int32Array {
    return this.values.slice(0, this.length);
  }
}

export interface LoadedFeed {
  feed: CompactFeed;
  /** Whether the feed still marks trips without bikes: `hints`, which has the marks, isn't part of GTFS. */
  hasBikeMarks: boolean;
  /** Stop index per Swiss stop number. */
  stopIndex: Map<string, number>;
  /** Minimum change time per stop, where the feed gives one for the station itself. */
  changeMinutes: Map<number, number>;
  /** Walks between different stops, in whole minutes. */
  footpaths: { from: number; to: number; minutes: number }[];
}

export async function loadFeed(dir: string, days: readonly string[]): Promise<LoadedFeed> {
  // Stops: every GTFS stop ID (platforms included) maps to its station's Swiss stop number.
  const stopIndex = new Map<string, number>();
  const stops: string[] = [];
  const stopOf = new Map<string, number>();
  for await (const row of rows(dir, "stops.txt")) {
    const didok = row("didok");
    if (!/^\d+$/.test(didok)) {
      continue;
    }
    let index = stopIndex.get(didok);
    if (index === undefined) {
      index = stops.length;
      stops.push(didok);
      stopIndex.set(didok, index);
    }
    stopOf.set(row("stop_id"), index);
    // Transfers name a station by its bare SLOID ("ch:1:sloid:3000"), which stops.txt
    // lists only as a parent ("Parentch:1:sloid:3000").
    const sloid = /^(?:Parent)?(ch:1:sloid:\d+)/.exec(row("stop_id"))?.[1];
    if (sloid && !stopOf.has(sloid)) {
      stopOf.set(sloid, index);
    }
  }

  const calendar: CalendarRow[] = [];
  for await (const row of rows(dir, "calendar.txt")) {
    const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map(
      (day) => row(day) === "1",
    );
    calendar.push({ serviceId: row("service_id"), weekdays, start: row("start_date"), end: row("end_date") });
  }
  const calendarDates: CalendarDateRow[] = [];
  for await (const row of rows(dir, "calendar_dates.txt")) {
    if (row("date") && days.includes(row("date"))) {
      calendarDates.push({ serviceId: row("service_id"), date: row("date"), exception: Number(row("exception_type")) });
    }
  }
  const services = activeServices(calendar, calendarDates, days);

  const agencies = new Map<string, string>();
  for await (const row of rows(dir, "agency.txt")) {
    agencies.set(row("agency_id"), row("agency_name"));
  }
  const routes = new Map<string, Omit<BikeTrip, "hints">>();
  for await (const row of rows(dir, "routes.txt")) {
    routes.set(row("route_id"), {
      line: row("route_short_name"),
      routeType: Number(row("route_type")),
      agency: agencies.get(row("agency_id")) ?? "",
    });
  }

  const tripIndex = new Map<string, number>();
  const tripDays: number[] = [];
  const tripBikes = days.map((): number[] => []);
  for await (const row of rows(dir, "trips.txt")) {
    const mask = services.get(row("service_id"));
    if (mask !== undefined) {
      tripIndex.set(row("trip_id"), tripDays.length);
      tripDays.push(mask);
      const route = routes.get(row("route_id"));
      if (route === undefined) {
        throw new Error(`trips.txt names unknown route ${row("route_id")}`);
      }
      const trip = { ...route, hints: row("hints") };
      days.forEach((day, i) => tripBikes[i]!.push(bikeRule(trip, day)));
    }
  }

  const frequencies = new Map<number, Frequency[]>();
  for await (const row of rows(dir, "frequencies.txt")) {
    const trip = tripIndex.get(row("trip_id"));
    if (trip !== undefined) {
      const repeats = frequencies.get(trip) ?? [];
      repeats.push({
        start: parseGtfsTime(row("start_time")),
        end: parseGtfsTime(row("end_time")),
        headway: Math.max(1, Math.round(Number(row("headway_secs")) / 60)),
      });
      frequencies.set(trip, repeats);
    }
  }

  // Stop times, trip by trip. The feed lists each trip's calls together and in order;
  // anything else would make the flat arrays wrong, so it fails loudly.
  const tripStart = new Int32Array(tripDays.length + 1).fill(-1);
  const callStop = new IntList();
  const callArrival = new IntList();
  const callDeparture = new IntList();
  const callFlags = new IntList();
  const seen = new Uint8Array(tripDays.length);
  let current = -1;
  let lastSequence = -1;
  for await (const row of rows(dir, "stop_times.txt")) {
    const trip = tripIndex.get(row("trip_id"));
    if (trip === undefined) {
      current = -1;
      continue;
    }
    const sequence = Number(row("stop_sequence"));
    if (trip !== current) {
      if (seen[trip] === 1) {
        throw new Error(`stop_times.txt lists trip ${row("trip_id")} in more than one block`);
      }
      seen[trip] = 1;
      tripStart[trip] = callStop.length;
      current = trip;
    } else if (sequence <= lastSequence) {
      throw new Error(`stop_times.txt lists trip ${row("trip_id")} out of order`);
    }
    lastSequence = sequence;
    const stop = stopOf.get(row("stop_id"));
    if (stop === undefined) {
      throw new Error(`stop_times.txt names unknown stop ${row("stop_id")}`);
    }
    callStop.push(stop);
    callArrival.push(parseGtfsTime(row("arrival_time")));
    callDeparture.push(parseGtfsTime(row("departure_time")));
    callFlags.push((row("pickup_type") === "1" ? NO_BOARDING : 0) | (row("drop_off_type") === "1" ? NO_ALIGHTING : 0));
  }
  // Trips are stored in the order the file lists them; give each its end.
  const order = [...tripStart.keys()]
    .filter((t) => t < tripDays.length && tripStart[t]! >= 0)
    .sort((a, b) => tripStart[a]! - tripStart[b]!);
  const tripEnd = new Int32Array(tripDays.length);
  order.forEach((trip, i) => {
    const next = order[i + 1];
    tripEnd[trip] = next === undefined ? callStop.length : tripStart[next]!;
  });

  // Rebuild in trip-index order, so each trip's calls run from tripStart[t] to tripStart[t + 1].
  const stopArray = callStop.toArray();
  const arrivalArray = callArrival.toArray();
  const departureArray = callDeparture.toArray();
  const flagArray = callFlags.toArray();
  const feed: CompactFeed = {
    stops,
    tripDays: Uint32Array.from(tripDays),
    tripBikes: tripBikes.map((notes) => Uint8Array.from(notes)),
    tripStart: new Int32Array(tripDays.length + 1),
    callStop: new Int32Array(callStop.length),
    callArrival: new Int32Array(callStop.length),
    callDeparture: new Int32Array(callStop.length),
    callFlags: new Uint8Array(callStop.length),
    frequencies,
  };
  let at = 0;
  for (let trip = 0; trip < tripDays.length; trip++) {
    feed.tripStart[trip] = at;
    const start = tripStart[trip]!;
    if (start < 0) {
      continue;
    }
    const end = tripEnd[trip]!;
    feed.callStop.set(stopArray.subarray(start, end), at);
    feed.callArrival.set(arrivalArray.subarray(start, end), at);
    feed.callDeparture.set(departureArray.subarray(start, end), at);
    feed.callFlags.set(Uint8Array.from(flagArray.subarray(start, end)), at);
    at += end - start;
  }
  feed.tripStart[tripDays.length] = at;

  // Transfers: a station's own minimum change time, and walks between stops. Rules for
  // particular trips or routes (guaranteed or impossible connections) are left out.
  const changeMinutes = new Map<number, number>();
  const walks = new Map<string, number>();
  for await (const row of rows(dir, "transfers.txt")) {
    if (
      row("from_trip_id") ||
      row("to_trip_id") ||
      row("from_route_id") ||
      row("to_route_id") ||
      row("transfer_type") !== "2"
    ) {
      continue;
    }
    const from = stopOf.get(row("from_stop_id"));
    const to = stopOf.get(row("to_stop_id"));
    const minutes = Math.ceil(Number(row("min_transfer_time")) / 60);
    if (from === undefined || to === undefined || !Number.isFinite(minutes)) {
      continue;
    }
    if (from !== to) {
      const key = `${from}>${to}`;
      walks.set(key, Math.min(walks.get(key) ?? Infinity, minutes));
    } else if (row("from_stop_id") === row("to_stop_id") && /^ch:1:sloid:\d+$/.test(row("from_stop_id"))) {
      changeMinutes.set(from, minutes);
    }
  }
  const footpaths = [...walks].map(([key, minutes]) => {
    const [from, to] = key.split(">").map(Number);
    return { from: from ?? 0, to: to ?? 0, minutes };
  });

  const hasBikeMarks = feed.tripBikes.some((notes) => notes.includes(NO_BIKES));
  return { feed, hasBikeMarks, stopIndex, changeMinutes, footpaths };
}

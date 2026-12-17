import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Catchments } from "@/lib/travel/join";

/**
 * The stored form of a day's catchments (`travel_rows`, direction "catchments"): gzipped
 * JSON with, per stop number, its hubs as [stop number, minutes to change there]. The run
 * writes one per day, so the page learns a home stop's hubs without reading every hub's legs.
 */
type Stored = Record<string, [id: string, change: number][]>;

export function encodeCatchments(catchments: Catchments): Uint8Array {
  const stored: Stored = {};
  for (const [stop, hubs] of catchments) {
    stored[stop] = hubs.map((hub) => [hub.id, hub.change]);
  }
  return gzipSync(JSON.stringify(stored));
}

export function decodeCatchments(bytes: Uint8Array): Catchments {
  const stored = JSON.parse(gunzipSync(bytes).toString("utf8")) as Stored;
  return new Map(Object.entries(stored).map(([stop, hubs]) => [stop, hubs.map(([id, change]) => ({ id, change }))]));
}

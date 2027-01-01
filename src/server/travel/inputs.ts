import "server-only";
import { createHash, type Hash } from "node:crypto";
import type { Timetable } from "@/lib/travel/timetable";

/**
 * Hashes of everything a day's travel rows are computed from, so a night can reuse a day
 * whose inputs haven't changed (docs/ARCHITECTURE.md, "Travel times"). Any change anywhere
 * in the day's timetable counts: the hash can't tell which origins it affects.
 */

export interface DayInputs {
  timetable: Timetable;
  /** Swiss stop number per stop index: the timetable's numbers mean these stops. */
  stops: readonly string[];
  /** Swiss stop numbers of the trailheads. */
  trailheads: readonly string[];
  /** Swiss stop numbers of the stops on the way, which only have journeys back. */
  onTheWay: readonly string[];
  /** Everything else that shapes the rows, such as the windows and the algorithm's version. */
  settings: unknown;
}

function updateBytes(hash: Hash, name: string, array: ArrayBufferView): void {
  // Name and length first, so two different splits of the same bytes can't hash alike.
  hash.update(`${name}:${array.byteLength};`);
  hash.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
}

export function dayInputHash({ timetable: tt, stops, trailheads, onTheWay, settings }: DayInputs): string {
  const hash = createHash("sha256");
  updateBytes(hash, "from", tt.from);
  updateBytes(hash, "to", tt.to);
  updateBytes(hash, "departure", tt.departure);
  updateBytes(hash, "arrival", tt.arrival);
  updateBytes(hash, "trip", tt.trip);
  updateBytes(hash, "board", tt.board);
  updateBytes(hash, "alight", tt.alight);
  updateBytes(hash, "bike", tt.bike);
  updateBytes(hash, "change", tt.change);
  updateBytes(hash, "walkStart", tt.walksFrom.start);
  updateBytes(hash, "walkStop", tt.walksFrom.stop);
  updateBytes(hash, "walkMinutes", tt.walksFrom.minutes);
  hash.update(`stops:${stops.join(",")};`);
  hash.update(`trailheads:${[...trailheads].sort().join(",")};`);
  hash.update(`onTheWay:${[...onTheWay].sort().join(",")};`);
  hash.update(`settings:${JSON.stringify(settings)};`);
  return hash.digest("hex");
}

/** The input hash of one origin's rows on a day. */
export function originInputHash(dayHash: string, origin: string): string {
  return createHash("sha256").update(`${dayHash}|${origin}`).digest("hex");
}

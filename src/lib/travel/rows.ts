/**
 * The binary form of one travel row: all journeys of one origin, date and direction, per
 * stop. Stored as `bytea` in `travel_rows` (see docs/ARCHITECTURE.md, "Travel times").
 *
 * Layout, little-endian: uint8 format version, uint32 stop count; then per stop its Swiss
 * stop number (uint32), its journey count (uint16) and per journey departure and arrival
 * in minutes after midnight (uint16 each).
 */
import type { Journey } from "./profile";

const FORMAT = 1;

/** Journeys per Swiss stop number, e.g. "8503000". */
export type TravelRow = Map<string, Journey[]>;

/** setUint16 would wrap silently: a bad time must fail instead. */
function isMinute(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 0xffff;
}

export function encodeTravelRow(row: TravelRow): Uint8Array {
  let size = 1 + 4;
  for (const journeys of row.values()) {
    size += 4 + 2 + journeys.length * 4;
  }
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, FORMAT);
  view.setUint32(1, row.size, true);
  let at = 5;
  for (const [stop, journeys] of row) {
    if (!/^\d{1,9}$/.test(stop)) {
      throw new Error(`Stop number ${stop} is not numeric`);
    }
    view.setUint32(at, Number(stop), true);
    view.setUint16(at + 4, journeys.length, true);
    at += 6;
    for (const { departure, arrival } of journeys) {
      if (!isMinute(departure) || !isMinute(arrival)) {
        throw new Error(`Journey ${departure}–${arrival} at stop ${stop} is not in whole minutes 0–65535`);
      }
      view.setUint16(at, departure, true);
      view.setUint16(at + 2, arrival, true);
      at += 4;
    }
  }
  return bytes;
}

export function decodeTravelRow(bytes: Uint8Array): TravelRow {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== FORMAT) {
    throw new Error(`Unknown travel row format ${view.getUint8(0)}`);
  }
  const row: TravelRow = new Map();
  const count = view.getUint32(1, true);
  let at = 5;
  for (let i = 0; i < count; i++) {
    const stop = String(view.getUint32(at, true));
    const length = view.getUint16(at + 4, true);
    at += 6;
    const journeys: Journey[] = [];
    for (let j = 0; j < length; j++) {
      journeys.push({ departure: view.getUint16(at, true), arrival: view.getUint16(at + 2, true) });
      at += 4;
    }
    row.set(stop, journeys);
  }
  return row;
}

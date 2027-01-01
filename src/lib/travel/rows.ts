/**
 * The binary form of one travel row: all journeys of one origin, date and direction, per
 * stop. Stored as `bytea` in `travel_rows` (see docs/ARCHITECTURE.md, "Travel times").
 *
 * Format 1, little-endian: uint8 format, uint32 stop count; then per stop its Swiss stop
 * number (uint32), its journey count (uint16) and per journey departure and arrival in
 * minutes after midnight (uint16 each).
 *
 * Format 2, about half the size: uint8 format, then varints (7 bits per byte, low bits
 * first): the stop count; per stop in ascending order the difference to the previous stop
 * number and the journey count; per journey the differences of departure and arrival to the
 * previous journey's (the first to 0), zigzag-coded so they may be negative. Journeys come
 * in order of departure, so most differences fit in one byte; times may be negative (a walk
 * to a stop where something leaves just after midnight).
 *
 * Format 3, for the journeys with a bike: format 2, with what the timetable says about it
 * (`bike.ts`) as one more byte per journey.
 */
import type { Journey } from "./profile";

/** Journeys per Swiss stop number, e.g. "8503000". */
export type TravelRow = Map<string, Journey[]>;

type Format = 1 | 2 | 3;

/** Times from format 2's range; format 1 only takes 0 to 65535. */
const MINUTES = 0xffff;

function checkStop(stop: string): number {
  if (!/^\d{1,9}$/.test(stop)) {
    throw new Error(`Stop number ${stop} is not numeric`);
  }
  return Number(stop);
}

/** setUint16 would wrap silently, a varint would grow without bound: a bad time must fail instead. */
function checkMinute(value: number, format: Format, stop: string): void {
  const min = format === 1 ? 0 : -MINUTES;
  if (!Number.isInteger(value) || value < min || value > MINUTES) {
    throw new Error(`Time ${value} at stop ${stop} is not in whole minutes ${min}–${MINUTES}`);
  }
}

function encodeFormat1(row: TravelRow): Uint8Array {
  let size = 1 + 4;
  for (const journeys of row.values()) {
    size += 4 + 2 + journeys.length * 4;
  }
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, 1);
  view.setUint32(1, row.size, true);
  let at = 5;
  for (const [stop, journeys] of row) {
    view.setUint32(at, checkStop(stop), true);
    view.setUint16(at + 4, journeys.length, true);
    at += 6;
    for (const { departure, arrival } of journeys) {
      checkMinute(departure, 1, stop);
      checkMinute(arrival, 1, stop);
      view.setUint16(at, departure, true);
      view.setUint16(at + 2, arrival, true);
      at += 4;
    }
  }
  return bytes;
}

/** Zigzag: 0, -1, 1, -2, … become 0, 1, 2, 3, …, so small negative numbers stay short. */
const zigzag = (value: number) => (value >= 0 ? 2 * value : -2 * value - 1);
const unzigzag = (value: number) => (value % 2 === 0 ? value / 2 : -(value + 1) / 2);

function encodeVarints(row: TravelRow, format: 2 | 3): Uint8Array {
  const bytes: number[] = [format];
  const varint = (value: number) => {
    let rest = value;
    while (rest >= 0x80) {
      bytes.push((rest % 0x80) | 0x80);
      rest = Math.floor(rest / 0x80);
    }
    bytes.push(rest);
  };
  const stops = [...row].map(([stop, journeys]) => ({ stop, number: checkStop(stop), journeys }));
  stops.sort((a, b) => a.number - b.number);
  varint(stops.length);
  let previousStop = 0;
  for (const { stop, number, journeys } of stops) {
    varint(number - previousStop);
    previousStop = number;
    varint(journeys.length);
    let previous = { departure: 0, arrival: 0 };
    for (const journey of journeys) {
      checkMinute(journey.departure, 2, stop);
      checkMinute(journey.arrival, 2, stop);
      varint(zigzag(journey.departure - previous.departure));
      varint(zigzag(journey.arrival - previous.arrival));
      if (format === 3) {
        bytes.push(journey.bike ?? 0);
      }
      previous = journey;
    }
  }
  return Uint8Array.from(bytes);
}

/** Format 1 only for tests: the app still reads rows stored in it before format 2. */
export function encodeTravelRow(row: TravelRow, format: Format = 2): Uint8Array {
  return format === 1 ? encodeFormat1(row) : encodeVarints(row, format);
}

function decodeFormat1(view: DataView): TravelRow {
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

function decodeVarints(bytes: Uint8Array, format: 2 | 3): TravelRow {
  let at = 1;
  const varint = (): number => {
    let value = 0;
    let scale = 1;
    for (;;) {
      if (at >= bytes.length) {
        throw new Error("Travel row ends in the middle of a number");
      }
      const byte = bytes[at++] ?? 0;
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) {
        return value;
      }
      scale *= 0x80;
    }
  };
  const row: TravelRow = new Map();
  const count = varint();
  let stop = 0;
  for (let i = 0; i < count; i++) {
    stop += varint();
    const length = varint();
    const journeys: Journey[] = [];
    let departure = 0;
    let arrival = 0;
    for (let j = 0; j < length; j++) {
      departure += unzigzag(varint());
      arrival += unzigzag(varint());
      const bike = format === 3 ? varint() : 0;
      journeys.push({ departure, arrival, ...(bike > 0 && { bike }) });
    }
    row.set(String(stop), journeys);
  }
  return row;
}

export function decodeTravelRow(bytes: Uint8Array): TravelRow {
  const format = bytes[0];
  if (format === 1) {
    return decodeFormat1(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  }
  if (format === 2 || format === 3) {
    return decodeVarints(bytes, format);
  }
  throw new Error(`Unknown travel row format ${format}`);
}

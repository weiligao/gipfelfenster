/**
 * The binary form of one travel row: all journeys of one origin, date and direction, per
 * stop. Stored as `bytea` in `travel_rows` (see docs/ARCHITECTURE.md, "Travel times").
 *
 * Format 1, little-endian: uint8 format, uint32 stop count; then per stop its Swiss stop
 * number (uint32), its journey count (uint16) and per journey departure and arrival in
 * minutes after midnight (uint16 each).
 *
 * Format 2, about half the size: uint8 format, then varints (`bytes.ts`):
 * the stop count; per stop in ascending order the difference to the previous stop
 * number and the journey count; per journey the differences of departure and arrival to the
 * previous journey's (the first to 0), zigzag-coded so they may be negative. Journeys come
 * in order of departure, so most differences fit in one byte; times may be negative (a walk
 * to a stop where something leaves just after midnight).
 */
import { ByteReader, ByteWriter } from "./bytes";
import type { Journey } from "./profile";

/** Journeys per Swiss stop number, e.g. "8503000". */
export type TravelRow = Map<string, Journey[]>;

type Format = 1 | 2;

/** Times from format 2's range; format 1 only takes 0 to 65535. */
const MINUTES = 0xffff;

export function checkStop(stop: string): number {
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

/** One stop's journeys in format 2, without their count. */
export function writeJourneys(out: ByteWriter, journeys: readonly Journey[], stop: string): void {
  let previous = { departure: 0, arrival: 0 };
  for (const journey of journeys) {
    checkMinute(journey.departure, 2, stop);
    checkMinute(journey.arrival, 2, stop);
    out.signed(journey.departure - previous.departure);
    out.signed(journey.arrival - previous.arrival);
    previous = journey;
  }
}

export function readJourneys(reader: ByteReader, count: number): Journey[] {
  const journeys: Journey[] = [];
  let departure = 0;
  let arrival = 0;
  for (let i = 0; i < count; i++) {
    departure += reader.signed();
    arrival += reader.signed();
    journeys.push({ departure, arrival });
  }
  return journeys;
}

function encodeFormat2(row: TravelRow): Uint8Array {
  const out = new ByteWriter(2);
  const stops = [...row].map(([stop, journeys]) => ({ stop, number: checkStop(stop), journeys }));
  stops.sort((a, b) => a.number - b.number);
  out.varint(stops.length);
  let previousStop = 0;
  for (const { stop, number, journeys } of stops) {
    out.varint(number - previousStop);
    previousStop = number;
    out.varint(journeys.length);
    writeJourneys(out, journeys, stop);
  }
  return out.bytes();
}

/** Format 1 only for tests: the app still reads rows stored in it before format 2. */
export function encodeTravelRow(row: TravelRow, format: Format = 2): Uint8Array {
  return format === 1 ? encodeFormat1(row) : encodeFormat2(row);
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

function decodeFormat2(bytes: Uint8Array): TravelRow {
  const reader = new ByteReader(bytes, 1);
  const row: TravelRow = new Map();
  const count = reader.varint();
  let stop = 0;
  for (let i = 0; i < count; i++) {
    stop += reader.varint();
    row.set(String(stop), readJourneys(reader, reader.varint()));
  }
  return row;
}

export function decodeTravelRow(bytes: Uint8Array): TravelRow {
  const format = bytes[0];
  if (format === 1) {
    return decodeFormat1(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  }
  if (format === 2) {
    return decodeFormat2(bytes);
  }
  throw new Error(`Unknown travel row format ${format}`);
}

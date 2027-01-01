/**
 * The binary form of a row of journeys with a bike (`travel_rows`, directions "bike-…"). Most
 * stops have the same journeys as without one, so the row refers to the normal row of the same
 * origin, date and direction and can only be read together with it.
 *
 * Format 3: uint8 format, then varints (`bytes.ts`): the stop count; per stop in ascending order
 *
 * - the difference to the previous stop number,
 * - 0 for the same journeys as in the normal row, otherwise their count + 1 and the journeys as in
 *   format 2 (`rows.ts`),
 * - the journeys' notes (`BIKE_NOTE`) in runs: length × 8 + notes, where length 0 means the rest.
 *
 * Stops without a journey are left out.
 */
import { BIKE_NOTE_BITS } from "./bike";
import { ByteReader, ByteWriter } from "./bytes";
import type { Journey } from "./profile";
import { checkStop, readJourneys, writeJourneys, type TravelRow } from "./rows";

const FORMAT = 3;
const NOTES = 1 << BIKE_NOTE_BITS;

const sameTime = (a: Journey, b: Journey | undefined) => a.departure === b?.departure && a.arrival === b.arrival;

const sameTimes = (a: readonly Journey[], b: readonly Journey[] | undefined) =>
  a.length === b?.length && a.every((journey, i) => sameTime(journey, b[i]));

function writeNotes(out: ByteWriter, journeys: readonly Journey[]): void {
  let start = 0;
  while (start < journeys.length) {
    const notes = journeys[start]?.notes ?? 0;
    let end = start + 1;
    while (end < journeys.length && (journeys[end]?.notes ?? 0) === notes) {
      end++;
    }
    out.varint((end === journeys.length ? 0 : end - start) * NOTES + notes);
    start = end;
  }
}

/** `normal`: the row without a bike of the same origin, date and direction. */
export function encodeBikeRow(row: TravelRow, normal: TravelRow): Uint8Array {
  const stops = [...row]
    .filter(([, journeys]) => journeys.length > 0)
    .map(([stop, journeys]) => ({ stop, number: checkStop(stop), journeys }))
    .sort((a, b) => a.number - b.number);
  const out = new ByteWriter(FORMAT);
  out.varint(stops.length);
  let previous = 0;
  for (const { stop, number, journeys } of stops) {
    out.varint(number - previous);
    previous = number;
    if (sameTimes(journeys, normal.get(stop))) {
      out.varint(0);
    } else {
      out.varint(journeys.length + 1);
      writeJourneys(out, journeys, stop);
    }
    writeNotes(out, journeys);
  }
  return out.bytes();
}

export function decodeBikeRow(bytes: Uint8Array, normal: TravelRow): TravelRow {
  if (bytes[0] !== FORMAT) {
    throw new Error(`Unknown bike row format ${bytes[0]}`);
  }
  const reader = new ByteReader(bytes, 1);
  const row: TravelRow = new Map();
  const count = reader.varint();
  let number = 0;
  for (let i = 0; i < count; i++) {
    number += reader.varint();
    const stop = String(number);
    const own = reader.varint();
    const journeys = own === 0 ? normal.get(stop) : readJourneys(reader, own - 1);
    if (journeys === undefined) {
      throw new Error(`Bike row refers to stop ${stop}, which the normal row doesn't have`);
    }
    const noted: Journey[] = [];
    while (noted.length < journeys.length) {
      const run = reader.varint();
      const notes = run % NOTES;
      const length = Math.floor(run / NOTES) || journeys.length - noted.length;
      for (const { departure, arrival } of journeys.slice(noted.length, noted.length + length)) {
        noted.push(notes === 0 ? { departure, arrival } : { departure, arrival, notes });
      }
    }
    row.set(stop, noted);
  }
  return row;
}

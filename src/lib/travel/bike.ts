/**
 * What the timetable says about taking a bike on a trip (docs/ARCHITECTURE.md, "Travel times").
 * The Swiss GTFS feed has the official codes in its non-standard column `hints`, for whole trips:
 * VN no bikes, VR and VS reservation required, VB limited space. Most trips have none.
 */

/** Notes on a journey with a bike, as bits; the heavier one is the higher bit. */
export const BIKE_NOTE = {
  /** Bikes go along if there is space. */
  ifSpace: 1,
  /** The timetable doesn't say whether bikes go along. */
  notStated: 2,
  /** A reservation may be required: the feed marks some trips also on days that need none. */
  reservation: 4,
} as const;

export type BikeNote = keyof typeof BIKE_NOTE;

/** The notes of a journey, the heaviest first. */
export function bikeNotes(notes = 0): BikeNote[] {
  return (["reservation", "notStated", "ifSpace"] as const).filter((note) => (notes & BIKE_NOTE[note]) !== 0);
}

/** How many bits the notes take. */
export const BIKE_NOTE_BITS = 3;

/** A trip that takes no bikes. */
export const NO_BIKES = 1 << BIKE_NOTE_BITS;

/** Railways in the extended GTFS route types, rack railways included. */
const isTrain = (routeType: number) => routeType >= 100 && routeType < 200;

/** The notes of a trip, or `NO_BIKES`. */
export function bikeRule(hints: string, routeType: number, agency: string): number {
  const codes = hints.split(" ");
  // A few trips have it for a part only, which the feed doesn't name: left out whole.
  if (codes.includes("VN")) {
    return NO_BIKES;
  }
  if (codes.includes("VR") || codes.includes("VS")) {
    return BIKE_NOTE.reservation;
  }
  // PostBus takes bikes if there is space wherever the timetable doesn't say otherwise.
  if (codes.includes("VB") || agency.startsWith("PostAuto")) {
    return BIKE_NOTE.ifSpace;
  }
  // SBB: bikes go along on many lines, and the timetable marks the trains with a rule.
  return isTrain(routeType) ? 0 : BIKE_NOTE.notStated;
}

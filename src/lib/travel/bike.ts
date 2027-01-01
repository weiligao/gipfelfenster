/**
 * What the timetable says about taking a bike on a trip, from the official codes (HRDF `ATTRIBUT`) that the Swiss GTFS
 * feed lists in `hints` of `trips.txt`. A code on part of a trip only (1 % of those without bikes) counts for all of it.
 */

/** Bits, the one that matters most highest: of equally fast ways, the profile scan takes the smaller number. */
export const BIKE_SPACE_LIMITED = 1;
export const BIKE_NOT_STATED = 2;
export const BIKE_RESERVATION = 4;
/** How many bits these take. */
export const BIKE_BITS = 3;

/**
 * GTFS route types of the trains in the Swiss feed: IC and EC, IR, R and RE, PE, S. Those that take no bikes are marked
 * (bls.ch, January 2027), so one without a code takes them. Not TGV and night trains, which have rules of their own.
 */
const TRAINS = new Set(["102", "103", "106", "107", "109"]);

/** PostBus marks the trips that take no bikes and takes them on the others if there is space (postauto.ch, January 2027). */
const POSTBUS = "801";

/** Bits of a trip, or null when it takes no bikes. */
export function tripBikes(hints: string, route: { agency: string; type: string } | undefined): number | null {
  const codes = new Set(hints.split(" "));
  if (codes.has("VN")) {
    return null;
  }
  const reservation = codes.has("VR") || codes.has("VS") ? BIKE_RESERVATION : 0;
  const limited = codes.has("VB") ? BIKE_SPACE_LIMITED : 0;
  // VK: a ticket from the local company, so it takes bikes. VT and VI say nothing of a bike on a trip within Switzerland.
  if (reservation || limited || codes.has("VK") || TRAINS.has(route?.type ?? "")) {
    return reservation | limited;
  }
  return route?.agency === POSTBUS ? BIKE_SPACE_LIMITED : BIKE_NOT_STATED;
}

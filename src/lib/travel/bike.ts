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
  /** A reservation may be required: the feed marks whole trips, also on days that need none. */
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

/** Easter Sunday of a year (Gregorian calendar, Meeus/Jones/Butcher), as the day of the month counted from 1 March. */
function easter(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = Math.floor((a + 11 * d + 22 * e) / 451);
  return d + e - 7 * f + 22;
}

/** InterCity lines that need a reservation every day of the season; the others only on the days below. */
const DAILY_LINES: ReadonlySet<string> = new Set(["IC2", "IC21", "IC5", "IC51"]);

/**
 * Whether SBB requires a reservation for a bike on an InterCity line on a date (YYYYMMDD): from 21 March to
 * 31 October, on most lines only from Friday to Sunday and on some holidays (sbb.ch, "Reisen mit Velos", January 2027;
 * check it with each new timetable). The feed's marks don't tell: in 2027 they go on after October, don't know
 * the day of the week and are missing on a third of the trains.
 */
function intercityNeedsReservation(line: string, date: string): boolean {
  const day = date.slice(4);
  if (day < "0321" || day > "1031") {
    return false;
  }
  if (DAILY_LINES.has(line)) {
    return true;
  }
  const year = Number(date.slice(0, 4));
  const time = Date.UTC(year, Number(date.slice(4, 6)) - 1, Number(date.slice(6, 8)));
  const fromEaster = Math.round((time - Date.UTC(year, 2, easter(year))) / 86_400_000);
  // Maundy Thursday, Easter Monday, the Wednesday before Ascension, Ascension and Whit Monday.
  return [0, 5, 6].includes(new Date(time).getUTCDay()) || [-3, 1, 38, 39, 50].includes(fromEaster) || day === "0801";
}

/** What `bikeRule` needs of a trip and its route. */
export interface BikeTrip {
  /** The feed's `hints`, codes with spaces between them. */
  hints: string;
  /** The line as the feed names it, e.g. "IC5". */
  line: string;
  routeType: number;
  agency: string;
}

/** The notes of a trip on a date (YYYYMMDD), or `NO_BIKES`. */
export function bikeRule({ hints, line, routeType, agency }: BikeTrip, date: string): number {
  const codes = hints.split(" ");
  // A few trips have it for a part only, which the feed doesn't name: left out whole.
  if (codes.includes("VN")) {
    return NO_BIKES;
  }
  // "IC" without a number are trains to other countries, with rules of their own: there the mark counts.
  const reservation = /^IC\d+$/.test(line)
    ? intercityNeedsReservation(line, date)
    : codes.includes("VR") || codes.includes("VS");
  if (reservation) {
    return BIKE_NOTE.reservation;
  }
  // PostBus takes bikes if there is space wherever the timetable doesn't say otherwise.
  if (codes.includes("VB") || agency.startsWith("PostAuto")) {
    return BIKE_NOTE.ifSpace;
  }
  // SBB: bikes go along on many lines, and the timetable marks the trains with a rule.
  return isTrain(routeType) ? 0 : BIKE_NOTE.notStated;
}

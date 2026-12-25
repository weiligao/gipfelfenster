import { distanceKm, type LonLat } from "../geo";
import { samplesAlong, type LinePoint } from "./line";
import { TOUR_SOURCES, type TourSource } from "./sources";
import type { RouteType, TourActivity } from "./tour";

/**
 * Finds the legs that are the same tour, by their lines: one that Camptocamp and SchweizMobil both
 * have, or a path that belongs to several signposted routes. Of each group one leg is shown, and the
 * others point to it (`legs.same_as`). Legs without a line can't be compared and stay on their own:
 * matched by start, summit, ascent and grade alone, up to 3 in 10 ski tours took another path.
 */

/** How close two lines must be to count as the same path, in kilometers. */
export const NEAR_KM = 0.05;
/** Lines are compared at places this far apart. */
const STEP_KM = 0.025;
/**
 * The share of each line that must run along the other. In December 2026 every pair of Camptocamp's
 * and Wanderland's hikes above it was the same tour; at 72 % came the first that wasn't.
 */
export const MIN_SHARED = 0.8;
/** How far apart the ends of two traverses may be: the same place, by another stop or trailhead. */
export const MAX_ENDS_KM = 1.5;

/**
 * Ski and snowshoe tours: tracks in open snow vary more than a path does, and neighboring summits
 * share most of their ascent. So the summit must be the same, and lines that keep within `WIDE_KM`
 * on `MIN_SHARED_WIDE` of their length match too, if start, ascent and grade agree. Of 770 ski
 * tours of Camptocamp's with a line, 68 matched one of swisstopo's in December 2026: none was
 * clearly another route, two were doubtful. Two routes of one source stay apart: they were variants.
 */
const BY_SUMMIT: ReadonlySet<TourActivity> = new Set(["skitouring", "snowshoeing"]);
/** How far a tour's summit may be from the other's line, and from its summit's elevation. */
const MAX_SUMMIT_KM = 0.15;
const MAX_SUMMIT_M = 15;
export const WIDE_KM = 0.1;
export const MIN_SHARED_WIDE = 0.75;
/** What else must agree for a match within `WIDE_KM`. */
const MAX_START_KM = 1;
const MAX_ASCENT_DIFFERENCE = 0.15;
const MAX_RANK_DIFFERENCE = 1;

/** A leg of one activity, with its line. */
export interface ComparableLeg {
  id: number;
  source: TourSource;
  externalId: string;
  routeType: RouteType;
  oneWay: boolean;
  line: readonly LinePoint[];
  accessPoints: readonly LonLat[];
  /** Its highest waypoint besides the access points; null when none has an elevation. */
  summit: (LonLat & { elevationM: number }) | null;
  ascentM: number | null;
  gradeRank: number | null;
}

const SOURCE_ORDER = Object.keys(TOUR_SOURCES);
const byNumber = new Intl.Collator("en", { numeric: true });

/**
 * Which leg is shown: by the order of `TOUR_SOURCES`; within a source the lowest number, which on
 * SchweizMobil puts national before regional and local routes.
 */
function byPrecedence(a: ComparableLeg, b: ComparableLeg): number {
  return (
    SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) || byNumber.compare(a.externalId, b.externalId)
  );
}

/** The shares of a line's places within `NEAR_KM` and within `WIDE_KM` of another line. */
interface Shares {
  near: number;
  wide: number;
}

/**
 * Places on lines, found by where they are. A cell is as wide as `reachKm`: whatever is that near
 * lies in a place's cell or one next to it.
 */
class Grid {
  private readonly cells = new Map<number, { place: LonLat; legId: number }[]>();
  private readonly cellLat: number;
  private readonly cellLon: number;

  constructor(private readonly reachKm: number) {
    this.cellLat = reachKm / 111;
    // At 45.5° N, south of Switzerland, where a degree of longitude is longest.
    this.cellLon = reachKm / (111 * Math.cos((45.5 * Math.PI) / 180));
  }

  add(places: readonly LonLat[], legId: number): void {
    for (const place of places) {
      const key = this.key(place);
      const cell = this.cells.get(key);
      if (cell) {
        cell.push({ place, legId });
      } else {
        this.cells.set(key, [{ place, legId }]);
      }
    }
  }

  /** The shares of `places` near each leg's line, of the legs within reach. */
  shares(places: readonly LonLat[]): Map<number, Shares> {
    const shares = new Map<number, Shares>();
    for (const place of places) {
      for (const [legId, km] of this.distances(place)) {
        const { near, wide } = shares.get(legId) ?? { near: 0, wide: 0 };
        shares.set(legId, {
          near: near + (km <= NEAR_KM ? 1 : 0),
          wide: wide + (km <= WIDE_KM ? 1 : 0),
        });
      }
    }
    const share = (count: number) => count / places.length;
    return new Map([...shares].map(([legId, { near, wide }]) => [legId, { near: share(near), wide: share(wide) }]));
  }

  private key(place: LonLat, dx = 0, dy = 0): number {
    return (Math.floor(place.lon / this.cellLon) + dx) * 1e6 + Math.floor(place.lat / this.cellLat) + dy;
  }

  /** The distance to each leg within reach. */
  private distances(place: LonLat): Map<number, number> {
    const found = new Map<number, number>();
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        for (const other of this.cells.get(this.key(place, dx, dy)) ?? []) {
          const km = distanceKm(place, other.place);
          if (km <= this.reachKm && km < (found.get(other.legId) ?? Infinity)) {
            found.set(other.legId, km);
          }
        }
      }
    }
    return found;
  }
}

/** A leg with places along its line. */
interface SampledLeg {
  leg: ComparableLeg;
  places: LonLat[];
}

/** Whether `leg` may be listed as `shown`, apart from their paths. */
function compatible(leg: ComparableLeg, shown: ComparableLeg): boolean {
  // Two of Camptocamp's routes stay apart: each has its own reports.
  if (leg.routeType !== shown.routeType || (leg.source === "camptocamp" && shown.source === "camptocamp")) {
    return false;
  }
  if (leg.routeType === "round-trip") {
    // Where a loop is started, and which way round, doesn't matter.
    return true;
  }
  const [from, to, shownFrom, shownTo] = [leg.line[0], leg.line.at(-1), shown.line[0], shown.line.at(-1)];
  if (!from || !to || !shownFrom || !shownTo) {
    return false;
  }
  const ends = (a: LonLat, b: LonLat) => Math.max(distanceKm(from, a), distanceKm(to, b)) <= MAX_ENDS_KM;
  if (shown.oneWay && leg.source !== "camptocamp") {
    // Hiding a leg that goes both ways, or the other way, would lose that direction.
    return leg.oneWay && ends(shownFrom, shownTo);
  }
  // Camptocamp doesn't say in which direction a traverse goes.
  return ends(shownFrom, shownTo) || ends(shownTo, shownFrom);
}

/** Whether two sources' legs go up the same summit: as high, and each one's on the other's line. */
function sameSummit(a: SampledLeg, b: SampledLeg): boolean {
  const reaches = ({ places }: SampledLeg, summit: LonLat) =>
    places.some((place) => distanceKm(place, summit) <= MAX_SUMMIT_KM);
  const [summitA, summitB] = [a.leg.summit, b.leg.summit];
  return (
    a.leg.source !== b.leg.source &&
    summitA !== null &&
    summitB !== null &&
    Math.abs(summitA.elevationM - summitB.elevationM) <= MAX_SUMMIT_M &&
    reaches(a, summitB) &&
    reaches(b, summitA)
  );
}

/** Whether start, ascent and grade agree. A grade that is missing doesn't contradict. */
function alike(leg: ComparableLeg, shown: ComparableLeg): boolean {
  return (
    leg.accessPoints.some((a) => shown.accessPoints.some((b) => distanceKm(a, b) <= MAX_START_KM)) &&
    leg.ascentM !== null &&
    shown.ascentM !== null &&
    Math.abs(leg.ascentM - shown.ascentM) <= MAX_ASCENT_DIFFERENCE * Math.max(leg.ascentM, shown.ascentM) &&
    (leg.gradeRank === null ||
      shown.gradeRank === null ||
      Math.abs(leg.gradeRank - shown.gradeRank) <= MAX_RANK_DIFFERENCE)
  );
}

/**
 * The legs that are the same tour as another one of `legs`, all of `activity`, each with the
 * leg shown for it. A leg is only compared with shown ones, so two tours that differ are never
 * joined through a third.
 */
export function sameTours(activity: TourActivity, legs: readonly ComparableLeg[]): Map<number, number> {
  const bySummit = BY_SUMMIT.has(activity);
  const reachKm = bySummit ? WIDE_KM : NEAR_KM;
  const same = new Map<number, number>();
  const shown = new Map<number, SampledLeg>();
  const grid = new Grid(reachKm);
  for (const leg of [...legs].sort(byPrecedence)) {
    const places = samplesAlong(leg.line, STEP_KM);
    const own = new Grid(reachKm);
    own.add(places, leg.id);
    let best: { id: number; shared: Shares } | null = null;
    for (const [id, there] of grid.shares(places)) {
      const other = shown.get(id);
      if (
        there.wide < MIN_SHARED_WIDE ||
        !other ||
        !compatible(leg, other.leg) ||
        (bySummit && !sameSummit({ leg, places }, other))
      ) {
        continue;
      }
      const back = own.shares(other.places).get(leg.id) ?? { near: 0, wide: 0 };
      const shared = { near: Math.min(there.near, back.near), wide: Math.min(there.wide, back.wide) };
      const matches =
        shared.near >= MIN_SHARED || (bySummit && shared.wide >= MIN_SHARED_WIDE && alike(leg, other.leg));
      if (matches && (best === null || shared.near > best.shared.near)) {
        best = { id, shared };
      }
    }
    if (best) {
      same.set(leg.id, best.id);
    } else {
      shown.set(leg.id, { leg, places });
      grid.add(places, leg.id);
    }
  }
  return same;
}

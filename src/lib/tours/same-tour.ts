import { distanceKm, type LonLat } from "../geo";
import { samplesAlong, type LinePoint } from "./line";
import { TOUR_SOURCES, type TourSource } from "./sources";
import type { RouteType } from "./tour";

/**
 * Finds the legs that are the same tour, by their lines: one that Camptocamp and SchweizMobil both
 * have, or a path that belongs to several signposted routes. Of each group one leg is shown, and the
 * others point to it (`legs.same_as`). Legs without a line can't be compared and stay on their own.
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

/** A leg of one activity, with its line. */
export interface ComparableLeg {
  id: number;
  source: TourSource;
  externalId: string;
  routeType: RouteType;
  oneWay: boolean;
  line: readonly LinePoint[];
}

const SOURCE_ORDER = Object.keys(TOUR_SOURCES);
const byNumber = new Intl.Collator("en", { numeric: true });

/**
 * Which leg is shown: Camptocamp's first, for its exact grade, named waypoints and reports; within
 * a source the lowest number, which on SchweizMobil puts national before regional and local routes.
 */
function byPrecedence(a: ComparableLeg, b: ComparableLeg): number {
  return (
    SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) || byNumber.compare(a.externalId, b.externalId)
  );
}

/** The cells of a grid as wide as `NEAR_KM`: whatever is that near lies in a place's cell or one next to it. */
const CELL_LAT = NEAR_KM / 111;
/** At 45.5° N, south of Switzerland, where a degree of longitude is longest. */
const CELL_LON = NEAR_KM / (111 * Math.cos((45.5 * Math.PI) / 180));
const cellKey = (x: number, y: number) => x * 1e6 + y;

/** Places on lines, found by where they are. */
class Grid {
  private readonly cells = new Map<number, { place: LonLat; legId: number }[]>();

  add(places: readonly LonLat[], legId: number): void {
    for (const place of places) {
      const key = cellKey(Math.floor(place.lon / CELL_LON), Math.floor(place.lat / CELL_LAT));
      const cell = this.cells.get(key);
      if (cell) {
        cell.push({ place, legId });
      } else {
        this.cells.set(key, [{ place, legId }]);
      }
    }
  }

  /** The share of `places` near each leg's line. */
  shares(places: readonly LonLat[]): Map<number, number> {
    const counts = new Map<number, number>();
    for (const place of places) {
      for (const legId of this.near(place)) {
        counts.set(legId, (counts.get(legId) ?? 0) + 1);
      }
    }
    return new Map([...counts].map(([legId, count]) => [legId, count / places.length]));
  }

  private near(place: LonLat): Set<number> {
    const found = new Set<number>();
    const [x, y] = [Math.floor(place.lon / CELL_LON), Math.floor(place.lat / CELL_LAT)];
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        for (const other of this.cells.get(cellKey(x + dx, y + dy)) ?? []) {
          if (!found.has(other.legId) && distanceKm(place, other.place) <= NEAR_KM) {
            found.add(other.legId);
          }
        }
      }
    }
    return found;
  }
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
  if (shown.oneWay) {
    // Hiding a leg that goes both ways, or the other way, would lose that direction.
    return leg.oneWay && ends(shownFrom, shownTo);
  }
  return ends(shownFrom, shownTo) || ends(shownTo, shownFrom);
}

/**
 * The legs that are the same tour as another one of `legs` (all of one activity), each with the
 * leg shown for it. A leg is only compared with shown ones, so two tours that differ are never
 * joined through a third.
 */
export function sameTours(legs: readonly ComparableLeg[]): Map<number, number> {
  const same = new Map<number, number>();
  const shown = new Map<number, { leg: ComparableLeg; places: LonLat[] }>();
  const grid = new Grid();
  for (const leg of [...legs].sort(byPrecedence)) {
    const places = samplesAlong(leg.line, STEP_KM);
    const own = new Grid();
    own.add(places, leg.id);
    let best: { id: number; shared: number } | null = null;
    for (const [id, share] of grid.shares(places)) {
      const other = shown.get(id);
      if (share < MIN_SHARED || !other || !compatible(leg, other.leg)) {
        continue;
      }
      const shared = Math.min(share, own.shares(other.places).get(leg.id) ?? 0);
      if (shared >= MIN_SHARED && (best === null || shared > best.shared)) {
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

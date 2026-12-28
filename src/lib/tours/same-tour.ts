import { distanceKm, type LonLat } from "../geo";
import { samplesAlong, type LinePoint } from "./line";
import { TOUR_SOURCES, type TourSource } from "./sources";
import type { RouteType, TourActivity } from "./tour";

/**
 * Finds the legs that are the same tour, by their lines: one that Camptocamp and SchweizMobil both
 * have, or a path that belongs to several signposted routes. Of each group one leg is shown, and the
 * others point to it (`legs.same_as`). Legs that share most of the way are variants, which link each other
 * (`legs.variants`). Legs without a line can't be compared and stay on their own:
 * matched by start, summit, ascent and grade alone, up to 3 in 10 ski tours took another path.
 */

/** Lines are compared at places this far apart. */
const STEP_KM = 0.025;

/** How close two lines must be to count as the same path, and on which share of each line. */
interface Tolerance {
  km: number;
  share: number;
}
/** In December 2026 every pair of Camptocamp's and Wanderland's hikes above 80 % was the same tour; at 72 % came the first that wasn't. */
export const ON_PATHS: Tolerance = { km: 0.05, share: 0.8 };
/** Tracks in open snow vary more than a path does. */
export const ON_SNOW: Tolerance = { km: 0.1, share: 0.75 };
/**
 * Two tours are variants when one runs along the other nearly all the way, and the other shares at least half of
 * its own: one takes the lift where the other walks, or goes on where the other ends. In December 2026 that linked
 * 54 pairs of hikes and rides; at 85 % a tour with a funicular for its first climb was missing. Ski and snowshoe
 * tours are variants by their target instead (variants.ts).
 */
export const VARIANT_SHARE = { shorter: 0.8, longer: 0.5 };
/** How far apart the ends of two traverses may be: the same place, by another stop or trailhead. */
export const MAX_ENDS_KM = 1.5;

/**
 * Ski and snowshoe tours: neighboring summits share most of their ascent, so the summit must be the same.
 * Then the path is enough: start, ascent and grade differ between sources that describe the same tour.
 * Of 770 ski tours of Camptocamp's with a line, 106 matched one of the SAC's in December 2026: about 6 of them
 * finish another way, such as through a couloir. At 80 %, half of those would go, and 13 right ones.
 * Two routes of one source stay apart: they were variants. Only a signposted trail that a canton and SchweizMobil
 * both have is one tour (`SAME_TRAIL_SHARE`).
 */
const BY_SUMMIT: ReadonlySet<TourActivity> = new Set(["skitouring", "snowshoeing"]);
/**
 * ASTRA's snowshoe and winter hiking trails: two of one source are the same only on nearly the same line, as when a
 * canton and SchweizMobil both have it. In December 2026 that were 2 pairs of snowshoe trails, the next most alike
 * shared 85 %; of the winter hiking trails none, and of the 3 pairs above 80 % two were loops or starts of their own.
 */
const SIGNPOSTED_TRAILS: ReadonlySet<TourSource> = new Set(["snowshoe_trails", "winter_trails"]);
export const SAME_TRAIL_SHARE = 0.95;
/** How far a tour's summit may be from the other's line, and from its summit's elevation. */
const MAX_SUMMIT_KM = 0.15;
const MAX_SUMMIT_M = 15;

/** A leg of one activity, with its line. */
export interface ComparableLeg {
  id: number;
  source: TourSource;
  externalId: string;
  routeType: RouteType;
  oneWay: boolean;
  line: readonly LinePoint[];
  /** Its highest waypoint besides the access points; null when none has an elevation. */
  summit: (LonLat & { elevationM: number }) | null;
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

  /** The share of `places` near each leg's line, of the legs within reach. */
  shares(places: readonly LonLat[]): Map<number, number> {
    const counts = new Map<number, number>();
    for (const legId of places.flatMap((place) => [...this.near(place)])) {
      counts.set(legId, (counts.get(legId) ?? 0) + 1);
    }
    return new Map([...counts].map(([legId, count]) => [legId, count / places.length]));
  }

  private key(place: LonLat, dx = 0, dy = 0): number {
    return (Math.floor(place.lon / this.cellLon) + dx) * 1e6 + Math.floor(place.lat / this.cellLat) + dy;
  }

  /** The legs within reach. */
  private near(place: LonLat): Set<number> {
    const found = new Set<number>();
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        for (const other of this.cells.get(this.key(place, dx, dy)) ?? []) {
          if (!found.has(other.legId) && distanceKm(place, other.place) <= this.reachKm) {
            found.add(other.legId);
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

/** Whether two one-way legs go in opposite directions, from end to end. */
function opposite({ leg: a }: SampledLeg, { leg: b }: SampledLeg): boolean {
  const [from, to, otherFrom, otherTo] = [a.line[0], a.line.at(-1), b.line[0], b.line.at(-1)];
  if (!a.oneWay || !b.oneWay || !from || !to || !otherFrom || !otherTo) {
    return false;
  }
  // A degree of longitude is about 0.69 degrees of latitude long.
  const east = (to.lon - from.lon) * (otherTo.lon - otherFrom.lon) * 0.69 ** 2;
  return east + (to.lat - from.lat) * (otherTo.lat - otherFrom.lat) < 0;
}

/** Whether two legs go up the same summit: as high, and each one's on the other's line. */
function sameSummit(a: SampledLeg, b: SampledLeg): boolean {
  const reaches = ({ places }: SampledLeg, summit: LonLat) =>
    places.some((place) => distanceKm(place, summit) <= MAX_SUMMIT_KM);
  const [summitA, summitB] = [a.leg.summit, b.leg.summit];
  return (
    summitA !== null &&
    summitB !== null &&
    Math.abs(summitA.elevationM - summitB.elevationM) <= MAX_SUMMIT_M &&
    reaches(a, summitB) &&
    reaches(b, summitA)
  );
}

/** Whether two legs come from one source that has them as two routes: signposted trails, and all tours to a summit. */
const areTwoRoutes = (a: ComparableLeg, b: ComparableLeg, shared: number, bySummit: boolean): boolean =>
  a.source === b.source && (SIGNPOSTED_TRAILS.has(a.source) ? shared < SAME_TRAIL_SHARE : bySummit);

/** Which legs belong together, by ID. */
export interface RelatedTours {
  /** The legs that are the same tour as another one, each with the leg shown for it. */
  same: Map<number, number>;
  /** The shown legs with variants, each with all of its own. */
  variants: Map<number, number[]>;
}

/**
 * The legs of `legs`, all of `activity`, that are the same tour or variants of one. A leg is only
 * compared with shown ones, so two tours that differ are never joined through a third.
 */
export function relatedTours(activity: TourActivity, legs: readonly ComparableLeg[]): RelatedTours {
  const bySummit = BY_SUMMIT.has(activity);
  const { km, share } = bySummit ? ON_SNOW : ON_PATHS;
  const same = new Map<number, number>();
  const variants = new Map<number, number[]>();
  const shown = new Map<number, SampledLeg>();
  const grid = new Grid(km);
  for (const leg of [...legs].sort(byPrecedence)) {
    const places = samplesAlong(leg.line, STEP_KM);
    const own = new Grid(km);
    own.add(places, leg.id);
    const sampled = { leg, places };
    let best: { id: number; shared: number } | null = null;
    const near: number[] = [];
    for (const [id, there] of grid.shares(places)) {
      const other = shown.get(id);
      if (there < VARIANT_SHARE.longer || !other || (bySummit && !sameSummit(sampled, other))) {
        continue;
      }
      const back = own.shares(other.places).get(leg.id) ?? 0;
      const shared = Math.min(there, back);
      const isSame = shared >= share && compatible(leg, other.leg) && !areTwoRoutes(leg, other.leg, shared, bySummit);
      if (isSame && (best === null || shared > best.shared)) {
        best = { id, shared };
      }
      if (
        !bySummit &&
        shared >= VARIANT_SHARE.longer &&
        Math.max(there, back) >= VARIANT_SHARE.shorter &&
        !opposite(sampled, other)
      ) {
        near.push(id);
      }
    }
    if (best) {
      same.set(leg.id, best.id);
    } else {
      for (const id of near) {
        variants.set(leg.id, [...(variants.get(leg.id) ?? []), id]);
        variants.set(id, [...(variants.get(id) ?? []), leg.id]);
      }
      shown.set(leg.id, sampled);
      grid.add(places, leg.id);
    }
  }
  return { same, variants };
}

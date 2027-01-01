import type { LonLat } from "../geo";
import type { Grade } from "../grades";
import type { SkiStyle } from "../ski-styles";
import type { Sourced } from "../sourced";
import { isDirected, journeyEnds } from "./journey-ends";
import type { LinePoint } from "./line";
import type { TourSource } from "./sources";
import type { SurfaceKm } from "./surface";
import type { Titles } from "./titles";
import type { RouteType, TourActivity } from "./tour";
import type { NamedKind, PointKind } from "./waypoint-kinds";

/**
 * What an import hands to the shared store (`src/server/tours/store.ts`), whichever source it
 * reads: one leg per source record and activity, with its places. Code under
 * `src/lib/sources/<source>/` maps its records to these.
 */

/** A place a leg starts, ends or passes, under the source's own ID. */
export interface ImportedPlace {
  externalId: string;
  name: string;
  elevationM: number | null;
  position: LonLat;
}

/** Where a leg starts or ends. It can be one of its points (a hut), under the same ID. */
export interface ImportedEnd extends ImportedPlace {
  /** The kind of place there, for an end that isn't one of the leg's points; none when only the source names it. */
  placeKind?: NamedKind;
}

/** How a leg's waypoint order was found: along its line, or estimated by distance. */
type WaypointOrderMethod = "line" | "distance";

/** Where the weather is checked besides the access points. */
export interface ImportedPoint extends ImportedPlace {
  kind: PointKind;
}

/**
 * Times in minutes and a length in kilometers, as the source states them; null where it states none. Gipfelfenster
 * calculates none of them.
 */
export interface StatedValues {
  /** Up to the target and down from it. */
  ascentMin: number | null;
  descentMin: number | null;
  /** On foot from the start to the end, and in the other direction: null where the signs lead only one way. */
  walkingMin: number | null;
  walkingBackMin: number | null;
  distanceKm: number | null;
}

/** The times alone, which only the tour's own page shows. */
export type StatedTimes = Omit<StatedValues, "distanceKm">;

/** Where a stated ascent is most likely counted from, found at import; what isn't known is null. */
export interface ClimbOrigin {
  elevationM: number | null;
  name: string | null;
  /** Whether the source lists the tour with a lift. */
  withLift: boolean;
}

export interface ImportedLeg {
  source: TourSource;
  /** The source record the leg comes from: its kind and ID in `source_records`. */
  record: { kind: string; externalId: string };
  activity: TourActivity;
  title: string;
  /** The title's language, or `UNKNOWN_LANGUAGE`. */
  lang: string;
  /** The source's titles in other languages; left out without any. */
  titles?: Titles | null;
  /** The leg's page at the source. */
  url: string;
  routeType: RouteType;
  /** Only from the first access point to the last, in the order of `accessPoints`. */
  oneWay: boolean;
  /**
   * Round trip: where it can start and end; none when that isn't known. Traverse: its ends and the access points it
   * passes between them; only one when the other end isn't known (of a one-way leg, the start).
   */
  accessPoints: ImportedEnd[];
  /** Its summits, passes, huts, crags and waterfalls, in no particular order. */
  points: ImportedPoint[];
  /**
   * The external IDs of its access points and points in the order one does the tour: along
   * the source's line, or estimated as the shortest way through them (src/lib/tours/route-order.ts);
   * null when neither works.
   */
  waypointOrder: { externalIds: string[]; method: WaypointOrderMethod } | null;
  /** The source's line, as precise as the source has it; null without one. */
  line: LinePoint[] | null;
  /** As the source states them; null when it doesn't. */
  ascentM: number | null;
  descentM: number | null;
  highestPointM: number | null;
  /** Where its ascent is counted from, if that isn't each of its starts; only Camptocamp's. */
  climbFrom?: ClimbOrigin | null;
  /** Times and length; left out by a source that states none. */
  stated?: Partial<StatedValues>;
  /** Its surface, only of ASTRA's hiking, cycling and mountain bike routes; null when it isn't known. */
  surface?: SurfaceKm | null;
  /** Aspects, e.g. ["N", "NW"]; empty when unknown. */
  aspects: string[];
  /** Of a cross-country trail: the styles it is groomed for; left out or empty when unknown. */
  skiStyles?: SkiStyle[];
  grade: Sourced<Grade> | null;
  /** A climb: the source's page on the way to its crag, an entry of its own or the crag's. */
  approachUrl?: string | null;
}

/** The ends of a leg, once each: where both are one place (a line back to its hut), the other end isn't known. */
export function distinctEnds(ends: readonly ImportedEnd[]): ImportedEnd[] {
  return [...new Map(ends.map((end) => [end.externalId, end])).values()];
}

/** A stop this near on foot serves a place, however far or high it is; the times are the network's (src/lib/walks). */
export const MAX_STOP_WALK_MIN = 45;
/**
 * The nearest stop also serves a place under the limits below, by the straight line, unless its walk is longer than
 * this. On 1,065 places Camptocamp rates, the two together are right for 996, the straight line alone for 995; no
 * tour lost its stop (December 2026).
 */
export const MAX_NEAREST_STOP_WALK_MIN = 120;
/** Another stop replaces the nearest if its walk is this much shorter. */
export const MIN_WALK_SAVED_MIN = 10;

/** How far an access point may be from its stop, in a straight line. */
export const MAX_STOP_DISTANCE_M = 2000;
/** A stop this near is right there, however much higher or lower. */
export const STOP_THERE_M = 500;
/**
 * A stop farther than that serves a place only if at most this much higher or lower; else it is mostly the valley's.
 * Of the limits tried on Camptocamp's 1,279 Swiss access points, this one agrees best with whether they have public
 * transport (December 2026).
 */
export const MAX_STOP_CLIMB_M = 200;

/**
 * Where the stop has no connection that day, the next ones count, but only this close: farther ones are often
 * across a valley. Three stops reach 366 of the 387 tours that gain a journey from any stop this close (December 2026).
 */
export const MAX_NEXT_STOP_DISTANCE_M = 1000;
export const MAX_NEXT_STOPS = 2;

/** Whether one can get to a leg's start and home from its end by public transport. */
export function hasTransport(leg: ImportedLeg, hasStop: (externalId: string) => boolean): boolean {
  const order = leg.waypointOrder?.externalIds;
  const accessPoints = order
    ? leg.accessPoints.toSorted((a, b) => order.indexOf(a.externalId) - order.indexOf(b.externalId))
    : leg.accessPoints;
  const needed = leg.routeType === "traverse" ? 2 : 1;
  return journeyEnds({ ...leg, accessPoints }).filter(({ externalId }) => hasStop(externalId)).length >= needed;
}

/**
 * The leg with only the starts and ends that have a stop, when those are enough for it; otherwise with all. A traverse
 * whose way is known keeps all: without its own end it would be another tour than its title and values say.
 */
export function preferStops(leg: ImportedLeg, hasStop: (externalId: string) => boolean): ImportedLeg {
  return isDirected(leg) || !hasTransport(leg, hasStop)
    ? leg
    : { ...leg, accessPoints: leg.accessPoints.filter(({ externalId }) => hasStop(externalId)) };
}

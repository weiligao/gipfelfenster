import type { LonLat } from "../geo";
import type { Grade } from "../grades";
import type { Sourced } from "../sourced";
import type { LinePoint } from "./line";
import type { TourSource } from "./sources";
import type { ClimbMethod, RouteType, TourActivity } from "./tour";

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

/** How a leg's waypoint order was found: along its line, or estimated by distance. */
type WaypointOrderMethod = "line" | "distance";

/** Where the weather is checked besides the access points. */
export interface ImportedPoint extends ImportedPlace {
  /** "high-point": the top of a climb, found on the line (`high-points.ts`) and named by its kilometer. */
  kind: "summit" | "pass" | "hut" | "crag" | "waterfall" | "high-point";
}

/** Horizontal distance up to the top and down to the end, in kilometers. */
export interface HorizontalKm {
  ascent: number;
  descent: number;
}

export interface ImportedLeg {
  source: TourSource;
  /** The source record the leg comes from: its kind and ID in `source_records`. */
  record: { kind: string; externalId: string };
  activity: TourActivity;
  title: string;
  lang: string;
  /** The leg's page at the source. */
  url: string;
  routeType: RouteType;
  /** Only from the first access point to the last, in the order of `accessPoints`. */
  oneWay: boolean;
  /** Round trip: where it can start and end. Traverse: its ends (at least two). */
  accessPoints: ImportedPlace[];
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
  ascentM: number | null;
  descentM: number | null;
  /** Whether the source states ascent and descent, or they are read from its line. */
  climbMethod: ClimbMethod;
  highestPointM: number | null;
  horizontalKm: Sourced<HorizontalKm> | null;
  /** Aspects, e.g. ["N", "NW"]; empty when unknown. */
  aspects: string[];
  grade: Sourced<Grade> | null;
}

/** How far an access point may be from its stop, in a straight line. */
export const MAX_STOP_DISTANCE_M = 2000;

export interface NearestStop {
  stopId: string;
  distanceM: number;
}

/** A leg that can be reached and left by public transport: a day tour. */
export interface DayLeg extends ImportedLeg {
  /** Only the access points with a stop within `MAX_STOP_DISTANCE_M`. */
  accessPoints: (ImportedPlace & { stop: NearestStop })[];
}

/**
 * Keeps the access points that have a stop. A round trip needs one of them, a traverse two
 * (both ends), or the leg can't be reached and left by public transport.
 */
export function withStops(
  leg: ImportedLeg,
  stopOf: (externalId: string) => NearestStop | null,
): { ok: true; leg: DayLeg } | { ok: false; reason: "no-stop-nearby" } {
  const accessPoints = leg.accessPoints.flatMap((accessPoint) => {
    const stop = stopOf(accessPoint.externalId);
    return stop ? [{ ...accessPoint, stop }] : [];
  });
  const needed = leg.routeType === "traverse" ? 2 : 1;
  if (accessPoints.length < needed) {
    return { ok: false, reason: "no-stop-nearby" };
  }
  return { ok: true, leg: { ...leg, accessPoints } };
}

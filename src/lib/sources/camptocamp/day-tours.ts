import type { RouteMapping, MappedTour, ExclusionReason } from "./route";
import { TOUR_ACTIVITIES, type TourActivity } from "../../tours/tour";

/**
 * The last step from a mapped route to a day tour: its access points need a stop nearby,
 * and the coverage report counts what made it.
 */

/** How far an access point may be from its stop, in a straight line. */
export const MAX_STOP_DISTANCE_M = 2000;

export interface NearestStop {
  stopId: string;
  distanceM: number;
}

type MappedAccessPoint = MappedTour["accessPoints"][number];

export interface DayTour extends MappedTour {
  /** Only the access points with a stop within `MAX_STOP_DISTANCE_M`. */
  accessPoints: (MappedAccessPoint & { stop: NearestStop })[];
}

type DayTourReason = ExclusionReason | "no-stop-nearby";

/**
 * Keeps the access points that have a stop. A round trip needs one of them, a traverse two
 * (both ends), or the tour can't be reached and left by public transport.
 */
export function withStops(
  tour: MappedTour,
  stopOf: (waypointId: number) => NearestStop | null,
): { ok: true; tour: DayTour } | { ok: false; reason: "no-stop-nearby" } {
  const accessPoints = tour.accessPoints.flatMap((accessPoint) => {
    const stop = stopOf(accessPoint.waypointId);
    return stop ? [{ ...accessPoint, stop }] : [];
  });
  const needed = tour.routeType === "traverse" ? 2 : 1;
  if (accessPoints.length < needed) {
    return { ok: false, reason: "no-stop-nearby" };
  }
  return { ok: true, tour: { ...tour, accessPoints } };
}

export interface Coverage {
  /** Routes looked at (stored and not withdrawn). */
  routes: number;
  /** Routes with at least one day tour. */
  usable: number;
  /** Tours per activity; an activity without tours is left out. */
  tours: Partial<Record<TourActivity, number>>;
  excluded: Partial<Record<DayTourReason, number>>;
}

export type RouteOutcome = { ok: true; tours: DayTour[] } | { ok: false; reason: DayTourReason };

export function coverageOf(outcomes: readonly RouteOutcome[]): Coverage {
  const coverage: Coverage = {
    routes: outcomes.length,
    usable: 0,
    tours: {},
    excluded: {},
  };
  for (const outcome of outcomes) {
    if (outcome.ok) {
      coverage.usable++;
      for (const tour of outcome.tours) {
        coverage.tours[tour.activity] = (coverage.tours[tour.activity] ?? 0) + 1;
      }
    } else {
      coverage.excluded[outcome.reason] = (coverage.excluded[outcome.reason] ?? 0) + 1;
    }
  }
  return coverage;
}

/** A mapped route after the stop rule: excluded if none of its tours keeps enough stops. */
export function routeOutcome(mapping: RouteMapping, stopOf: (waypointId: number) => NearestStop | null): RouteOutcome {
  if (!mapping.ok) {
    return mapping;
  }
  const tours = mapping.tours.flatMap((tour) => {
    const result = withStops(tour, stopOf);
    return result.ok ? [result.tour] : [];
  });
  return tours.length > 0 ? { ok: true, tours } : { ok: false, reason: "no-stop-nearby" };
}

const REASONS: Record<DayTourReason, string> = {
  invalid: "Record doesn't have the expected shape",
  "no-tour-activity": "None of the imported activities (e.g. only mountain biking)",
  "multi-day": "Two days or more",
  "no-access-point": "No access point (often starts at a hut)",
  "no-end-point": "Traverse with a single access point (ends at a hut or unknown)",
  "no-stop-nearby": `No stop within ${MAX_STOP_DISTANCE_M / 1000} km of the access point (a traverse: of both ends)`,
};

const ACTIVITY_NAMES: Record<TourActivity, string> = {
  skitouring: "Ski tours",
  snowshoeing: "Snowshoe tours",
  hiking: "Hikes",
  via_ferrata: "Via ferrata tours",
  mountaineering: "High alpine tours",
  rock_climbing: "Climbing",
  ice_climbing: "Ice climbing",
  mountain_biking: "Mountain bike tours",
};

/** The coverage report as Markdown, for the GitHub Actions job summary. */
export function coverageMarkdown(coverage: Coverage): string {
  const percent = coverage.routes > 0 ? Math.round((coverage.usable / coverage.routes) * 100) : 0;
  const rows = (Object.keys(REASONS) as DayTourReason[])
    .filter((reason) => coverage.excluded[reason])
    .map((reason) => `| ${REASONS[reason]} | ${coverage.excluded[reason]} |`);
  return [
    `**${coverage.usable} of ${coverage.routes} routes usable** (${percent} %).`,
    "",
    "| Tour type | Tours |",
    "|---|---|",
    ...TOUR_ACTIVITIES.map((activity) => `| ${ACTIVITY_NAMES[activity]} | ${coverage.tours[activity] ?? 0} |`),
    "",
    "| Excluded | Routes |",
    "|---|---|",
    ...rows,
    "",
  ].join("\n");
}

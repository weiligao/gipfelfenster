import { z } from "zod";
import { DEFAULT_MUNTER_RATES, munterMinutes } from "../duration";
import { distanceKm, webMercatorToLonLat, type LonLat } from "../geo";
import { skiGrade, snowshoeGrade, type Grade } from "../grades";
import type { Sourced } from "../sourced";

/**
 * Maps a Camptocamp route (`GET https://api.camptocamp.org/routes/<id>?cook=de`) to the
 * tours Gipfelfenster lists: one per winter activity of the route. Routes that can't be
 * used say why, so the import can report its coverage.
 */

export type TourActivity = "skitouring" | "snowshoeing";

const TOUR_ACTIVITIES: readonly TourActivity[] = ["skitouring", "snowshoeing"];

export type ExclusionReason =
  /** The record doesn't have the expected shape. */
  | "invalid"
  /** Neither a ski nor a snowshoe tour. */
  | "no-winter-activity"
  /** Camptocamp gives only durations of two days or more. */
  | "multi-day"
  /** No access waypoint with coordinates, so no start stop can be found (often a route from a hut). */
  | "no-access-point"
  /** A one-way tour with a single access point: the other end is a hut or unknown. */
  | "no-end-point";

/**
 * round-trip: back to the start (out and back, or a loop), so the end stop is the start stop.
 * traverse: ends elsewhere. Camptocamp doesn't say which access point is the start, so
 * the travel-time step tries both directions.
 */
type RouteType = "round-trip" | "traverse";

/** Horizontal distance up to the top and down to the end, in kilometres. */
interface HorizontalKm {
  ascent: number;
  descent: number;
}

interface AccessPoint {
  waypointId: number;
  name: string;
  elevationM: number | null;
  position: LonLat;
}

export interface CatalogueTour {
  routeId: number;
  activity: TourActivity;
  /** "Summit: route", in the language Camptocamp chose for `cook=de`. */
  title: string;
  lang: string;
  url: string;
  routeType: RouteType;
  /** Round trip: where it can start and end. Traverse: its ends (at least two). */
  accessPoints: AccessPoint[];
  /** Null when Camptocamp doesn't give it. */
  ascentM: number | null;
  /** Null when Camptocamp gives neither descent nor ascent. */
  descentM: number | null;
  highestPointM: number | null;
  /**
   * From Camptocamp's route length, split evenly between ascent and descent ("parsed"),
   * or else the straight line from the access point to the top and back ("calculated",
   * a lower bound). Null when neither is known.
   */
  horizontalKm: Sourced<HorizontalKm> | null;
  /** Aspects of the route, e.g. ["N", "NW"]. */
  aspects: string[];
  grade: Sourced<Grade> | null;
  /**
   * Moving time in minutes with Munter's default rates, without buffer; null (unknown)
   * without an ascent. Without a horizontal distance only the elevation counts.
   */
  duration: Sourced<number> | null;
}

export type RouteMapping = { ok: true; tours: CatalogueTour[] } | { ok: false; reason: ExclusionReason };

const CAMPTOCAMP_LICENCE = { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" };

/** A GeoJSON point as Camptocamp sends it: a JSON string in EPSG:3857. */
const pointSchema = z
  .string()
  .transform((geom, ctx): unknown => {
    try {
      return JSON.parse(geom);
    } catch {
      // A throw would escape safeParse; report it as an issue so the route is "invalid".
      ctx.addIssue({ code: "custom", message: "geom is not JSON" });
      return z.NEVER;
    }
  })
  .pipe(z.object({ type: z.literal("Point"), coordinates: z.tuple([z.number(), z.number()]) }));

const localeSchema = z.object({
  lang: z.string(),
  title: z.string(),
  title_prefix: z.string().nullish(),
});

const waypointSchema = z.object({
  document_id: z.number().int(),
  waypoint_type: z.string(),
  elevation: z.number().nullish(),
  geometry: z.object({ geom: pointSchema.nullish() }).nullish(),
  locales: z.array(localeSchema),
});

const routeSchema = z.object({
  document_id: z.number().int(),
  activities: z.array(z.string()),
  durations: z.array(z.string()).nullish(),
  elevation_max: z.number().nullish(),
  height_diff_up: z.number().nullish(),
  height_diff_down: z.number().nullish(),
  route_length: z.number().nullish(),
  orientations: z.array(z.string()).nullish(),
  route_types: z.array(z.string()).nullish(),
  labande_global_rating: z.string().nullish(),
  snowshoe_rating: z.string().nullish(),
  locales: z.array(localeSchema),
  associations: z.object({ waypoints: z.array(waypointSchema) }),
});

type Route = z.infer<typeof routeSchema>;

export function mapRoute(raw: unknown, asOf: string): RouteMapping {
  const parsed = routeSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: "invalid" };
  }
  const route = parsed.data;
  // With `cook`, the first locale is the one Camptocamp chose for the requested language.
  const [locale] = route.locales;
  if (!locale) {
    return { ok: false, reason: "invalid" };
  }

  const activities = TOUR_ACTIVITIES.filter((activity) => route.activities.includes(activity));
  if (activities.length === 0) {
    return { ok: false, reason: "no-winter-activity" };
  }
  if (route.durations && route.durations.length > 0 && !route.durations.includes("1")) {
    return { ok: false, reason: "multi-day" };
  }
  const accessPoints = accessPointsOf(route);
  if (accessPoints.length === 0) {
    return { ok: false, reason: "no-access-point" };
  }
  const routeType = routeTypeOf(route);
  if (routeType === "traverse" && accessPoints.length < 2) {
    return { ok: false, reason: "no-end-point" };
  }

  const ascentM = route.height_diff_up && route.height_diff_up > 0 ? route.height_diff_up : null;
  // Camptocamp leaves the descent empty for most out-and-back routes.
  const descentM = route.height_diff_down ?? ascentM;
  const url = `https://www.camptocamp.org/routes/${route.document_id}/${locale.lang}`;
  const horizontal = horizontalKmOf(route, routeType, accessPoints);
  const sourced = <T>(value: T, method: Sourced<T>["method"]): Sourced<T> => ({
    value,
    source: { name: "Camptocamp", url },
    licence: CAMPTOCAMP_LICENCE,
    asOf,
    method,
  });

  const tours = activities.map((activity): CatalogueTour => {
    const grade = activity === "skitouring" ? skiGradeOf(route) : snowshoeGradeOf(route);
    const minutes =
      ascentM === null
        ? null
        : munterMinutes(
            {
              ascentM,
              descentM: descentM ?? ascentM,
              ascentKm: horizontal?.value.ascent ?? 0,
              descentKm: horizontal?.value.descent ?? 0,
            },
            DEFAULT_MUNTER_RATES[activity],
          );
    return {
      routeId: route.document_id,
      activity,
      title: titleOf(locale),
      lang: locale.lang,
      url,
      routeType,
      accessPoints,
      ascentM,
      descentM,
      highestPointM: route.elevation_max ?? null,
      horizontalKm: horizontal && sourced(horizontal.value, horizontal.method),
      aspects: route.orientations ?? [],
      // Both grades are converted to SAC scales, so they are "parsed".
      grade: grade && sourced(grade, "parsed"),
      duration: minutes === null ? null : sourced(minutes, "calculated"),
    };
  });
  return { ok: true, tours };
}

function horizontalKmOf(
  route: Route,
  routeType: RouteType,
  accessPoints: AccessPoint[],
): { value: HorizontalKm; method: "parsed" | "calculated" } | null {
  if (route.route_length && route.route_length > 0) {
    const half = route.route_length / 2000;
    return { value: { ascent: half, descent: half }, method: "parsed" };
  }
  const top = topOf(route);
  const [start] = accessPoints;
  // A traverse ends at another access point; which end is the start isn't known.
  const end = routeType === "traverse" ? accessPoints[accessPoints.length - 1] : start;
  if (!top || !start || !end) {
    return null;
  }
  return {
    value: { ascent: distanceKm(start.position, top), descent: distanceKm(top, end.position) },
    method: "calculated",
  };
}

/** The highest waypoint of the route other than an access point: usually the summit, or a hut. */
function topOf(route: Route): LonLat | null {
  let top: { elevation: number; position: LonLat } | null = null;
  for (const waypoint of route.associations.waypoints) {
    const geom = waypoint.geometry?.geom;
    const elevation = waypoint.elevation;
    if (
      ["access", "virtual"].includes(waypoint.waypoint_type) ||
      !geom ||
      elevation === null ||
      elevation === undefined
    ) {
      continue;
    }
    if (!top || elevation > top.elevation) {
      top = { elevation, position: webMercatorToLonLat(geom.coordinates) };
    }
  }
  return top?.position ?? null;
}

/**
 * A route that can be done as a round trip counts as one, even if it is also listed as a
 * traverse. Routes without a type are assumed to be round trips, the most common kind.
 */
function routeTypeOf(route: Route): RouteType {
  const types = route.route_types ?? [];
  const roundTrip = ["return_same_way", "loop", "loop_hut"].some((type) => types.includes(type));
  return types.includes("traverse") && !roundTrip ? "traverse" : "round-trip";
}

function accessPointsOf(route: Route): AccessPoint[] {
  return route.associations.waypoints.flatMap((waypoint) => {
    const geom = waypoint.geometry?.geom;
    if (waypoint.waypoint_type !== "access" || !geom) {
      return [];
    }
    return [
      {
        waypointId: waypoint.document_id,
        name: waypoint.locales[0]?.title.trim() ?? "",
        elevationM: waypoint.elevation ?? null,
        position: webMercatorToLonLat(geom.coordinates),
      },
    ];
  });
}

function titleOf(locale: z.infer<typeof localeSchema>): string {
  const prefix = locale.title_prefix?.trim();
  const title = locale.title.trim();
  return prefix ? `${prefix}: ${title}` : title;
}

function skiGradeOf(route: Route): Grade | null {
  return route.labande_global_rating ? skiGrade(route.labande_global_rating) : null;
}

function snowshoeGradeOf(route: Route): Grade | null {
  return route.snowshoe_rating ? snowshoeGrade(route.snowshoe_rating) : null;
}

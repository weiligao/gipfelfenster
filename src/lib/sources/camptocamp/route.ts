import { z } from "zod";
import { distanceKm, webMercatorToLonLat, type LonLat } from "../../geo";
import {
  alpineGrade,
  hikingGrade,
  iceGrade,
  mtbGrade,
  rockGrade,
  skiGrade,
  snowshoeGrade,
  viaFerrataGrade,
  type Grade,
} from "../../grades";
import type { Sourced } from "../../sourced";
import type { HorizontalKm, ImportedLeg, ImportedPlace, ImportedPoint } from "../../tours/imported";
import { fillElevations } from "../../tours/line";
import { orderAlongLine, orderByDistance } from "../../tours/route-order";
import { TOUR_SOURCES } from "../../tours/sources";
import type { RouteType, TourActivity } from "../../tours/tour";

/**
 * Maps a Camptocamp route (`GET https://api.camptocamp.org/routes/<id>?cook=de`) to the
 * tours Gipfelfenster lists: one per tour type of the route. Routes that can't be used say
 * why, so the import can report its coverage.
 */

/**
 * Camptocamp's activities (`act`) that the import lists, and the tour type each becomes.
 * Mountain climbing and snow, ice and mixed routes are both alpine tours, graded on the same
 * scale. Left out: paragliding, slacklining.
 */
const CAMPTOCAMP_ACTIVITIES = {
  skitouring: "skitouring",
  snowshoeing: "snowshoeing",
  hiking: "hiking",
  via_ferrata: "via_ferrata",
  mountain_climbing: "mountaineering",
  snow_ice_mixed: "mountaineering",
  rock_climbing: "rock_climbing",
  ice_climbing: "ice_climbing",
  mountain_biking: "mountain_biking",
} as const satisfies Record<string, TourActivity>;

export type CamptocampActivity = keyof typeof CAMPTOCAMP_ACTIVITIES;

/** Camptocamp's activities whose tours are of one of these types. */
export function camptocampActivitiesOf(types: readonly TourActivity[]): CamptocampActivity[] {
  return (Object.keys(CAMPTOCAMP_ACTIVITIES) as CamptocampActivity[]).filter((activity) =>
    types.includes(CAMPTOCAMP_ACTIVITIES[activity]),
  );
}

function isCamptocampActivity(activity: string): activity is CamptocampActivity {
  return Object.hasOwn(CAMPTOCAMP_ACTIVITIES, activity);
}

/** The tour types of Camptocamp's activities, each once; activities it doesn't import are left out. */
export function tourActivitiesOf(activities: readonly string[]): TourActivity[] {
  return [...new Set(activities.filter(isCamptocampActivity).map((activity) => CAMPTOCAMP_ACTIVITIES[activity]))];
}

export type ExclusionReason =
  /** The record doesn't have the expected shape. */
  | "invalid"
  /** None of the activities the import lists (e.g. only mountain biking). */
  | "no-tour-activity"
  /** Camptocamp gives only durations of two days or more. */
  | "multi-day"
  /** No access waypoint with coordinates, so no start stop can be found (often a route from a hut). */
  | "no-access-point"
  /** A one-way tour with a single access point: the other end is a hut or unknown. */
  | "no-end-point";

/**
 * One tour per tour type of the route (`ImportedLeg`). Its access points are the route's;
 * its points are the summits, passes, huts, crags and waterfalls Camptocamp links to it. A crag,
 * or for an ice climb its frozen waterfall, is where the climbing is, often well above the
 * access point. Huts count like summits: in a sample of 80 routes, every hut on a route with a
 * track lay on it (4–21 m), though a hut only near the route would count too. Other waypoint
 * types are left out. Camptocamp lists them in no order, so the order comes from the route's line
 * where it has one (about 1 in 5 routes), or else is the shortest way through them. Ascent is null when Camptocamp doesn't give it,
 * descent when it gives neither descent nor ascent. The horizontal distances come from
 * Camptocamp's route length, split evenly between ascent and descent ("parsed"), or else the
 * straight line from the access point to the top and back ("calculated", a lower bound). The
 * title is "Summit: route", in the language Camptocamp chose for `cook=de`.
 */
export type RouteMapping = { ok: true; tours: ImportedLeg[] } | { ok: false; reason: ExclusionReason };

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

/**
 * A route's line as Camptocamp sends it: a JSON string in EPSG:3857, a LineString or a
 * MultiLineString (its parts in order), with the elevation as a third coordinate. About half the
 * lines have no elevations, and some have a gap; Camptocamp then leaves out the coordinate or
 * sends 0. A line that can't be read is left out, not the route.
 */
const lineSchema = z
  .string()
  .transform((geom, ctx): unknown => {
    try {
      return JSON.parse(geom);
    } catch {
      ctx.addIssue({ code: "custom", message: "geom_detail is not JSON" });
      return z.NEVER;
    }
  })
  .pipe(
    z.union([
      z.object({ type: z.literal("LineString"), coordinates: z.array(z.array(z.number()).min(2)) }),
      z.object({ type: z.literal("MultiLineString"), coordinates: z.array(z.array(z.array(z.number()).min(2))) }),
    ]),
  )
  .transform((line) =>
    fillElevations(
      (line.type === "LineString" ? line.coordinates : line.coordinates.flat()).map(([x = 0, y = 0, z = 0]) => ({
        ...webMercatorToLonLat([x, y]),
        elevationM: z > 0 ? z : null,
      })),
    ),
  );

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
  geometry: z.object({ geom_detail: lineSchema.nullish().catch(null) }).nullish(),
  labande_global_rating: z.string().nullish(),
  snowshoe_rating: z.string().nullish(),
  hiking_rating: z.string().nullish(),
  via_ferrata_rating: z.string().nullish(),
  global_rating: z.string().nullish(),
  rock_free_rating: z.string().nullish(),
  ice_rating: z.string().nullish(),
  mtb_down_rating: z.string().nullish(),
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

  const activities = [...tourActivitiesOf(route.activities)];
  if (activities.length === 0) {
    return { ok: false, reason: "no-tour-activity" };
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
    license: TOUR_SOURCES.camptocamp.license,
    asOf,
    method,
  });

  const points = pointsOf(route);
  const places = [
    ...accessPoints.map((place) => ({ ...place, access: true })),
    ...points.map((place) => ({ ...place, access: false })),
  ];
  const line = route.geometry?.geom_detail;
  const alongLine = line ? orderAlongLine(places, line) : null;
  const byDistance = alongLine ? null : orderByDistance(places, routeType);
  let waypointOrder: ImportedLeg["waypointOrder"] = null;
  if (alongLine) {
    waypointOrder = { externalIds: alongLine, method: "line" };
  } else if (byDistance) {
    waypointOrder = { externalIds: byDistance, method: "distance" };
  }
  const tours = activities.map((activity): ImportedLeg => {
    const grade = gradeOf(route, activity);
    return {
      source: "camptocamp",
      record: { kind: "route", externalId: String(route.document_id) },
      activity,
      title: titleOf(locale),
      lang: locale.lang,
      url,
      routeType,
      // Camptocamp doesn't say which end is the start.
      oneWay: false,
      accessPoints,
      points,
      waypointOrder,
      line: line && line.length > 1 ? line : null,
      ascentM,
      descentM,
      climbMethod: "stated",
      highestPointM: route.elevation_max ?? null,
      horizontalKm: horizontal && sourced(horizontal.value, horizontal.method),
      aspects: route.orientations ?? [],
      // Read from Camptocamp's own field and, for ski, snowshoe and alpine tours, converted to
      // an SAC scale: "parsed".
      grade: grade && sourced(grade, "parsed"),
    };
  });
  return { ok: true, tours };
}

function horizontalKmOf(
  route: Route,
  routeType: RouteType,
  accessPoints: ImportedPlace[],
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

type Waypoint = Route["associations"]["waypoints"][number];

function waypointsOf<T extends string>(route: Route, types: readonly T[]): (ImportedPlace & { kind: T })[] {
  return route.associations.waypoints.flatMap((waypoint: Waypoint) => {
    const geom = waypoint.geometry?.geom;
    const kind = types.find((type) => type === waypoint.waypoint_type);
    if (kind === undefined || !geom) {
      return [];
    }
    return [
      {
        kind,
        externalId: String(waypoint.document_id),
        name: waypoint.locales[0]?.title.trim() ?? "",
        elevationM: waypoint.elevation ?? null,
        position: webMercatorToLonLat(geom.coordinates),
      },
    ];
  });
}

function accessPointsOf(route: Route): ImportedPlace[] {
  return waypointsOf(route, ["access"]).map(({ kind: _, ...point }) => point);
}

function pointsOf(route: Route): ImportedPoint[] {
  return waypointsOf(route, ["summit", "pass", "hut", "climbing_outdoor", "waterfall"]).map((point) => ({
    ...point,
    kind: point.kind === "climbing_outdoor" ? "crag" : point.kind,
  }));
}

function titleOf(locale: z.infer<typeof localeSchema>): string {
  const prefix = locale.title_prefix?.trim();
  const title = locale.title.trim();
  return prefix ? `${prefix}: ${title}` : title;
}

/** Each tour type's grade field on Camptocamp and how it's read. */
const GRADES: Record<TourActivity, { field: keyof Route; read: (original: string) => Grade | null }> = {
  skitouring: { field: "labande_global_rating", read: skiGrade },
  snowshoeing: { field: "snowshoe_rating", read: snowshoeGrade },
  hiking: { field: "hiking_rating", read: hikingGrade },
  via_ferrata: { field: "via_ferrata_rating", read: viaFerrataGrade },
  mountaineering: { field: "global_rating", read: alpineGrade },
  rock_climbing: { field: "rock_free_rating", read: rockGrade },
  ice_climbing: { field: "ice_rating", read: iceGrade },
  mountain_biking: { field: "mtb_down_rating", read: mtbGrade },
};

function gradeOf(route: Route, activity: TourActivity): Grade | null {
  const { field, read } = GRADES[activity];
  const original = route[field];
  return typeof original === "string" && original !== "" ? read(original) : null;
}

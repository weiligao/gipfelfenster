import { z } from "zod";
import { webMercatorToLonLat } from "../../geo";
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
import type { ImportedPlace } from "../../tours/imported";
import { fillElevations } from "../../tours/line";
import type { TourActivity } from "../../tours/tour";
import { pointSchema } from "./point";

/** A Camptocamp route as its API sends it (`GET https://api.camptocamp.org/routes/<id>?cook=de`), and what is read from it as it stands. */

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
/** The tour types Camptocamp has tours of. */
export type CamptocampTourActivity = (typeof CAMPTOCAMP_ACTIVITIES)[CamptocampActivity];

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
export function tourActivitiesOf(activities: readonly string[]): CamptocampTourActivity[] {
  return [...new Set(activities.filter(isCamptocampActivity).map((activity) => CAMPTOCAMP_ACTIVITIES[activity]))];
}

/** Tours that climb at a crag or waterfall, which often is all Camptocamp names. */
export const CLIMBS: readonly TourActivity[] = ["rock_climbing", "ice_climbing", "mountaineering", "via_ferrata"];

/** Mont Blanc's: a line that goes higher has impossible elevations. */
const MAX_ELEVATION_M = 4810;

/**
 * A route's line as Camptocamp sends it: a JSON string in EPSG:3857, a LineString or a
 * MultiLineString (its parts in order), with the elevation as a third coordinate. About half the
 * lines have no elevations, and some have a gap; Camptocamp then leaves out the coordinate or
 * sends 0. A few have impossible ones (32,768 m); their others can't be trusted either, so such a line
 * counts as one without. A line that can't be read is left out, not the route.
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
  .transform((line) => {
    const vertices = line.type === "LineString" ? line.coordinates : line.coordinates.flat();
    const plausible = vertices.every(([, , z = 0]) => z <= MAX_ELEVATION_M);
    return fillElevations(
      vertices.map(([x = 0, y = 0, z = 0]) => ({
        ...webMercatorToLonLat([x, y]),
        elevationM: plausible && z > 0 ? z : null,
      })),
    );
  });

const localeSchema = z.object({
  lang: z.string(),
  title: z.string(),
  title_prefix: z.string().nullish(),
});

const waypointSchema = z.object({
  document_id: z.number().int(),
  waypoint_type: z.string(),
  version: z.number().int().optional(),
  elevation: z.number().nullish(),
  geometry: z.object({ geom: pointSchema.nullish() }).nullish(),
  locales: z.array(localeSchema),
});

/** The difficulty by tour type, of a route or as someone who did it reports it. */
export const GRADE_FIELDS = {
  labande_global_rating: z.string().nullish(),
  snowshoe_rating: z.string().nullish(),
  hiking_rating: z.string().nullish(),
  via_ferrata_rating: z.string().nullish(),
  global_rating: z.string().nullish(),
  rock_free_rating: z.string().nullish(),
  ice_rating: z.string().nullish(),
  mtb_down_rating: z.string().nullish(),
};
type GradeFields = z.infer<z.ZodObject<typeof GRADE_FIELDS>>;

export const routeSchema = z.object({
  document_id: z.number().int(),
  activities: z.array(z.string()),
  elevation_max: z.number().nullish(),
  elevation_min: z.number().nullish(),
  height_diff_up: z.number().nullish(),
  height_diff_down: z.number().nullish(),
  orientations: z.array(z.string()).nullish(),
  route_types: z.array(z.string()).nullish(),
  geometry: z.object({ geom_detail: lineSchema.nullish().catch(null) }).nullish(),
  ...GRADE_FIELDS,
  /** Set when the record is stored (`trim.ts`); records stored before December 2026 lack it until they are fetched again. */
  described: z.boolean().optional(),
  /** Set likewise: the waypoints its description mentions, by first mention. */
  mentioned: z.array(z.number()).optional(),
  /** Set likewise: its description ends at its only access point. */
  returns: z.boolean().optional(),
  /** Set likewise: swisstopo's name for where the ascent is counted from, if the text names it. */
  climb_start: z.string().nullish(),
  /** Kept since then too. */
  lift_access: z.boolean().nullish(),
  locales: z.array(localeSchema),
  /** Its titles in all of the site's languages, if it has several; records stored before 30 December 2026 lack them until they are fetched again. */
  titles: z.array(localeSchema).optional(),
  associations: z.object({ waypoints: z.array(waypointSchema) }),
});

export type Route = z.infer<typeof routeSchema>;

type Waypoint = Route["associations"]["waypoints"][number];

export function waypointsOf<T extends string>(route: Route, types: readonly T[]): (ImportedPlace & { kind: T })[] {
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

export function accessPointsOf(route: Route): ImportedPlace[] {
  return waypointsOf(route, ["access"]).map(({ kind: _, ...point }) => point);
}

/** Camptocamp's types of waypoints one can sleep at. */
export const HUTS = ["hut", "gite", "shelter", "bivouac"] as const;

/** The route's waypoints by name, with where Camptocamp has them. */
export const namedWaypointsOf = (route: Route) =>
  route.associations.waypoints.flatMap(({ document_id: id, geometry, locales: [locale] }) => {
    const at = geometry?.geom && webMercatorToLonLat(geometry.geom.coordinates);
    return at && locale ? [{ id, name: locale.title, at }] : [];
  });

/** Each tour type's grade field on Camptocamp and how it's read. */
const GRADES: Record<CamptocampTourActivity, { field: keyof GradeFields; read: (original: string) => Grade | null }> = {
  skitouring: { field: "labande_global_rating", read: skiGrade },
  snowshoeing: { field: "snowshoe_rating", read: snowshoeGrade },
  hiking: { field: "hiking_rating", read: hikingGrade },
  via_ferrata: { field: "via_ferrata_rating", read: viaFerrataGrade },
  mountaineering: { field: "global_rating", read: alpineGrade },
  rock_climbing: { field: "rock_free_rating", read: rockGrade },
  ice_climbing: { field: "ice_rating", read: iceGrade },
  mountain_biking: { field: "mtb_down_rating", read: mtbGrade },
};

export function gradeOf(record: GradeFields, activity: CamptocampTourActivity): Grade | null {
  const { field, read } = GRADES[activity];
  const original = record[field];
  return original ? read(original) : null;
}

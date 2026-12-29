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
import {
  distinctEnds,
  type HorizontalKm,
  type ImportedEnd,
  type ImportedLeg,
  type ImportedPlace,
  type ImportedPoint,
} from "../../tours/imported";
import { fillElevations, samplesAlong, type LinePoint } from "../../tours/line";
import {
  END_KM,
  isSimilar,
  namedEnd,
  officialPoint,
  UNNAMED,
  waypointsAlong,
  type NamedPlaces,
} from "../../tours/named-places";
import { climbOrigin, isAtElevation } from "./climb-from";
import { NO_CRAGS, type Crags } from "./crag";
import {
  againstBearing,
  dashEnds,
  isReversed,
  mentioned,
  titleBearing,
  titleChain,
  titleEnds,
  type TitleEnds,
} from "./direction";
import { pointSchema } from "./point";
import { isBackwards, orderAlongLine, orderByDistance } from "../../tours/route-order";
import { TOUR_SOURCES } from "../../tours/sources";
import type { RouteType, TourActivity } from "../../tours/tour";
import { isLocalPlace, type PointKind } from "../../tours/waypoint-kinds";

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

export type ExclusionReason =
  /** The record doesn't have the expected shape. */
  | "invalid"
  /** None of the activities the import lists (e.g. only paragliding). */
  | "no-tour-activity"
  /** Only the walk to a crag: not a tour, but the crag's climbs link it. */
  | "access-walk";

/**
 * One tour per tour type of the route (`ImportedLeg`). Its access points are the route's, and where
 * those are missing, what else tells where it starts or ends (`endsOf`);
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
export type RouteMapping =
  /** `startFromCrag`: only the page of its crag says where it starts. */
  | { ok: true; tours: ImportedLeg[]; startFromCrag: boolean }
  | { ok: false; reason: ExclusionReason; approach?: Approach };

/** The page that describes the way to these crags. */
interface Approach {
  url: string;
  /** The external IDs of the crags. */
  crags: string[];
}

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

const routeSchema = z.object({
  document_id: z.number().int(),
  activities: z.array(z.string()),
  elevation_max: z.number().nullish(),
  elevation_min: z.number().nullish(),
  height_diff_up: z.number().nullish(),
  height_diff_down: z.number().nullish(),
  route_length: z.number().nullish(),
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
  associations: z.object({ waypoints: z.array(waypointSchema) }),
});

type Route = z.infer<typeof routeSchema>;

/** «Accès pédestre»: an entry for the walk from the parking lot to a crag, 145 in December 2026. */
const ACCESS_WALK = /acc[èe]s p[ée]destre/i;

/** Whether a route is a climb with neither an access point nor a line, so that its crag may tell the start. */
function lacksStart(route: Route): boolean {
  return (
    tourActivitiesOf(route.activities).some((activity) => CLIMBS.includes(activity)) &&
    accessPointsOf(route).length === 0 &&
    (route.geometry?.geom_detail ?? []).length < 2
  );
}

/** The crags of the climbs without a start, each with the highest version their records know. */
export function cragsOfClimbsWithoutStart(payloads: readonly unknown[]): Map<number, number> {
  const crags = new Map<number, number>();
  for (const payload of payloads) {
    const { data } = routeSchema.safeParse(payload);
    if (!data || !lacksStart(data)) {
      continue;
    }
    for (const { document_id: id, waypoint_type: type, version = 0 } of data.associations.waypoints) {
      if (type === "climbing_outdoor") {
        crags.set(id, Math.max(version, crags.get(id) ?? 0));
      }
    }
  }
  return crags;
}

/** `crags`: what the pages of the crags say that `cragsOfClimbsWithoutStart` names. */
export function mapRoute(raw: unknown, places: NamedPlaces, asOf: string, crags: Crags = NO_CRAGS): RouteMapping {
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
  if (ACCESS_WALK.test(locale.title)) {
    const crags = waypointsOf(route, ["climbing_outdoor"]).map(({ externalId }) => externalId);
    const isLinked = route.described && crags.length > 0;
    return { ok: false, reason: "access-walk", ...(isLinked && { approach: { url: pageOf(route, locale), crags } }) };
  }
  const line = route.geometry?.geom_detail;
  const routeType = routeTypeOf(route, line ?? []);
  const listedPoints = pointsOf(route, line ?? [], places);
  const ownCrags = lacksStart(route)
    ? waypointsOf(route, ["climbing_outdoor"]).flatMap(({ externalId }) => crags.get(externalId) ?? [])
    : [];
  const approachUrl = ownCrags.find((crag) => crag.approachUrl)?.approachUrl ?? null;
  const cragStarts = distinctEnds(ownCrags.flatMap(({ start }) => start ?? []));
  const found = endsOf(route, routeType, listedPoints, line ?? [], places, cragStarts);
  const ends = found.map((end): ImportedEnd => {
    if (listedPoints.some(({ externalId }) => externalId === end.externalId)) {
      return end;
    }
    const named = namedEnd(end, places);
    // Camptocamp lists some places twice, as the start and as a hut or waterfall: one waypoint.
    const listed = listedPoints.find(
      (point) =>
        isListedTwice(point, end) ||
        (point.kind === "hut" && named.placeKind === "hut" && distanceKm(point.position, end.position) <= END_KM) ||
        ((isLocalPlace(point.kind) ? "place" : point.kind) === (named.placeKind ?? "place") &&
          point.name === named.name &&
          distanceKm(point.position, end.position) <= SAME_PLACE_KM),
    );
    return listed ?? named;
  });
  const accessPoints = distinctEnds(ends);
  // A bisse or locality at the start or end is that place, under its official name.
  const own = listedPoints.filter(
    (point) =>
      !isLocalPlace(point.kind) ||
      accessPoints.every((end) => end.externalId === point.externalId || !isSimilar(end, point)),
  );
  const [official, others] = [own.filter(isOfficial), own.filter((point) => !isOfficial(point))];
  const along = line && line.length > 1 ? waypointsAlong(line, [...accessPoints, ...official], places, others) : [];
  const points = [...own, ...along.map(({ point }) => point)];

  const ascentM = route.height_diff_up && route.height_diff_up > 0 ? route.height_diff_up : null;
  // Empty for most out-and-back routes; then the page says so.
  const descentM = route.height_diff_down ?? null;
  const url = pageOf(route, locale);
  const horizontal = horizontalKmOf(route, routeType, accessPoints);
  const sourced = <T>(value: T, method: Sourced<T>["method"]): Sourced<T> => ({
    value,
    source: { name: "Camptocamp", url },
    license: TOUR_SOURCES.camptocamp.license,
    asOf,
    method,
  });

  const endIds = new Set(accessPoints.map(({ externalId }) => externalId));
  const waypoints = [
    ...accessPoints.map((place) => ({ ...place, access: true })),
    ...points.filter(({ externalId }) => !endIds.has(externalId)).map((place) => ({ ...place, access: false })),
  ];
  const alongLine = line ? orderAlongLine(waypoints, line) : null;
  const strung = titleChain(locale.title, namedWaypointsOf(route));
  const chains = [strung.chain, withText(strung, route.mentioned ?? []) ?? []];
  const inTitle = placesAt(route, mentioned(locale.title, namedWaypointsOf(route)), accessPoints);
  const stated = endsInTitle(route, locale);
  // A stop next to a summit isn't an end because the title names the summit.
  const canBeEnd = (id: number) =>
    route.associations.waypoints.some((at) => at.document_id === id && !["summit", "pass"].includes(at.waypoint_type));
  const between = stated.from.length === 1 && stated.to.length === 1 ? [...stated.from, ...stated.to] : [];
  const hints = {
    ascentM,
    descentM,
    starts: placesAt(route, stated.from.filter(canBeEnd), accessPoints),
    finishes: placesAt(route, stated.to.filter(canBeEnd), accessPoints),
    // Where the title doesn't say which is which, those it names first and last are likely ends.
    namedEnds: [...inTitle.slice(0, 1), ...inTitle.slice(-1)],
    chains: routeType === "traverse" ? [...chains, between].map((ids) => placesAt(route, ids, waypoints)) : [],
  };
  const byDistance = alongLine ? null : orderByDistance(waypoints, routeType, hints);
  let waypointOrder: ImportedLeg["waypointOrder"] = null;
  if (alongLine) {
    waypointOrder = { externalIds: alongLine, method: "line" };
  } else if (byDistance) {
    waypointOrder = { externalIds: byDistance, method: "distance" };
  }
  if (
    routeType === "traverse" &&
    waypointOrder &&
    goesBackwards(route, stated, titleBearing(locale.title), waypointOrder.externalIds, waypoints, {
      ascentM,
      descentM,
    })
  ) {
    const { method, externalIds } = waypointOrder;
    const reversed = method === "distance" ? orderByDistance(waypoints.toReversed(), routeType, hints) : null;
    // Estimated again, as a hut comes before a summit on the way up; but only between the same ends.
    const isSame =
      accessPoints.length < 2 || (reversed?.[0] === externalIds.at(-1) && reversed?.at(-1) === externalIds[0]);
    waypointOrder = { externalIds: isSame && reversed ? reversed : externalIds.toReversed(), method };
  }
  // The lowest point of a traverse is often where it ends, and then says nothing of its start.
  const inOrder = waypointOrder?.externalIds.filter((id) => endIds.has(id)) ?? [];
  const end = routeType === "traverse" ? accessPoints.find(({ externalId }) => externalId === inOrder.at(-1)) : null;
  const climbFrom = climbOrigin(
    {
      topM: route.elevation_max,
      lowestM: isAtElevation(end, route.elevation_min) ? null : route.elevation_min,
      ascentM,
    },
    accessPoints,
    {
      places: [...accessPoints, ...listedPoints.filter(({ kind }) => kind !== "hut" && kind !== "summit")],
      hut: startHut(route, locale.title, places),
      inText: route.climb_start ?? null,
    },
    route.lift_access ?? false,
  );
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
      highestPointM: route.elevation_max ?? null,
      climbFrom,
      horizontalKm: horizontal && sourced(horizontal.value, horizontal.method),
      aspects: route.orientations ?? [],
      // Read from Camptocamp's own field and, for ski, snowshoe and alpine tours, converted to
      // an SAC scale: "parsed".
      grade: grade && sourced(grade, "parsed"),
      approachUrl: CLIMBS.includes(activity) ? approachUrl : null,
    };
  });
  return { ok: true, tours, startFromCrag: cragStarts.length > 0 && found === cragStarts };
}

/** How far a waypoint may be from the place of the tour that stands for it: its stop, or swisstopo's point. */
const SAME_END_KM = 1;

/** The route's waypoints by name, with where Camptocamp has them. */
const namedWaypointsOf = (route: Route) =>
  route.associations.waypoints.flatMap(({ document_id: id, geometry, locales: [locale] }) => {
    const at = geometry?.geom && webMercatorToLonLat(geometry.geom.coordinates);
    return at && locale ? [{ id, name: locale.title, at }] : [];
  });

/** The external IDs of the places that stand for these waypoints of the route; a waypoint without one is left out. */
function placesAt(route: Route, ids: readonly number[], places: readonly ImportedPlace[]): string[] {
  const waypoints = namedWaypointsOf(route);
  return ids.flatMap((id) => {
    const waypoint = waypoints.find((candidate) => candidate.id === id);
    const [nearest] = places
      .map(({ externalId, position }) => ({ externalId, km: waypoint ? distanceKm(waypoint.at, position) : Infinity }))
      .sort((a, b) => a.km - b.km);
    return nearest && nearest.km <= SAME_END_KM ? [nearest.externalId] : [];
  });
}

/**
 * The title's order of places with those the description mentions around them, or null unless it mentions at least two
 * of the title's, in the same order. Alone it is about as often wrong, as it also names variants and the way back; so
 * nothing comes before a start or after an end that the title names.
 */
function withText({ chain, startsAtFirst, endsAtLast }: ReturnType<typeof titleChain>, inText: readonly number[]) {
  const shared = chain.filter((id) => inText.includes(id));
  const at = shared.map((id) => inText.indexOf(id));
  if (shared.length < 2 || at.some((index, i) => i > 0 && index < (at[i - 1] ?? 0))) {
    return null;
  }
  const from = startsAtFirst ? inText.indexOf(chain[0] ?? 0) : 0;
  const to = endsAtLast ? inText.indexOf(chain.at(-1) ?? 0) : inText.length - 1;
  return inText.slice(Math.max(from, 0), to < 0 ? undefined : to + 1);
}

/**
 * The ends a route's title names, the surest first: with arrows or words, then with dashes, then with dashes in its
 * prefix («Haute Route Chamonix - Zermatt»), which is for both directions where the title gives one («Sens E → W»).
 */
function endsInTitle(route: Route, { title, title_prefix: prefix }: Route["locales"][number]): TitleEnds {
  const waypoints = namedWaypointsOf(route);
  return (
    titleEnds(title, waypoints) ??
    dashEnds(title, waypoints) ??
    (prefix && !titleBearing(title) ? dashEnds(prefix, waypoints) : null) ?? { from: [], to: [] }
  );
}

/**
 * Whether a traverse goes against `order`: as the ends its title names say, else its compass direction (after the
 * description, where the ends lie across it), else its stated ascent and descent, else the order in which its
 * description mentions the waypoints.
 */
function goesBackwards(
  route: Route,
  stated: TitleEnds,
  bearing: ReturnType<typeof titleBearing>,
  order: readonly string[],
  places: readonly (ImportedPlace & { access: boolean })[],
  climb: { ascentM: number | null; descentM: number | null },
): boolean {
  const inOrder = order.flatMap((id) => places.find(({ externalId }) => externalId === id) ?? []);
  const waypoints = namedWaypointsOf(route);
  /** Where along the tour these waypoints lie. */
  const positions = (ids: readonly number[]) =>
    ids.flatMap((id) => {
      const waypoint = waypoints.find((candidate) => candidate.id === id);
      const [nearest] = inOrder
        .map(({ position }, index) => ({ index, km: waypoint ? distanceKm(waypoint.at, position) : Infinity }))
        .sort((a, b) => a.km - b.km);
      return nearest && nearest.km <= SAME_END_KM ? [nearest.index] : [];
    });
  const [from, to] = [positions(stated.from), positions(stated.to)];
  // Without both: the one it names can still be the access point at the wrong end of the order.
  const isAt = (at: readonly number[], index: number) => at.includes(index) && inOrder[index]?.access === true;
  const last = inOrder.length - 1;
  const byOneEnd = isReversed([
    ...(isAt(from, 0) || isAt(to, last) ? [1] : []),
    ...(isAt(from, last) || isAt(to, 0) ? [-1] : []),
  ]);
  const byTitle = isReversed(from.flatMap((start) => to.map((end) => end - start))) ?? byOneEnd;
  const [first, end] = [inOrder[0]?.position, inOrder.at(-1)?.position];
  const inText = positions(route.mentioned ?? []);
  const byText = isReversed(inText.slice(1).map((at, i) => at - (inText[i] ?? at)));
  const compass = bearing && first && end ? againstBearing(bearing, first, end) : null;
  const byBearing = compass && (compass.clear ? compass.against : (byText ?? compass.against));
  return byTitle ?? byBearing ?? isBackwards(order, places, climb) ?? byText ?? false;
}

const pageOf = (route: Route, { lang }: { lang: string }) =>
  `https://www.camptocamp.org/routes/${route.document_id}/${lang}`;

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
function routeTypeOf(route: Route, line: readonly LinePoint[]): RouteType {
  const types = route.route_types ?? [];
  if (types.length === 0 && climbsBetweenEnds(route)) {
    return "traverse";
  }
  const roundTrip = ["return_same_way", "loop", "loop_hut"].some((type) => types.includes(type));
  return types.includes("traverse") && !roundTrip && !isDrawnLoop(route, line) && !isDescribedLoop(route, line)
    ? "traverse"
    : "round-trip";
}

/**
 * The hut a route can start from: its only one, else the one its title goes from («Vignettes → Bouquetins»), else the
 * first its description mentions. By elevation alone it would often be the one where a traverse ends.
 */
function startHut(route: Route, title: string, places: NamedPlaces): ImportedPlace | null {
  const huts = waypointsOf(route, HUTS);
  const named = huts.map(({ externalId, name }) => ({ id: Number(externalId), name }));
  const from = (titleEnds(title, named) ?? dashEnds(title, named))?.from ?? [];
  const [first] = from.length > 0 ? from : (route.mentioned ?? []).filter((id) => named.some((hut) => hut.id === id));
  const hut = huts.length === 1 ? huts[0] : huts.find(({ externalId }) => externalId === String(first));
  return hut ? (officialPoint({ ...hut, kind: "hut" }, places) ?? hut) : null;
}

/**
 * Whether the stated ascent and descent lead from one access point over the top to another: a route without a type is
 * a traverse then. Two access points or a difference alone don't tell: many are other ways to start, and many hikes
 * only go up. An ascent that doesn't reach the top starts elsewhere, as to the Monte Rosa hut from the lift.
 */
function climbsBetweenEnds(route: Route): boolean {
  const { height_diff_up: up, height_diff_down: down, elevation_max: top } = route;
  if (typeof up !== "number" || typeof down !== "number" || Math.abs(up - down) <= MAX_LOOP_DIFFERENCE_M) {
    return false;
  }
  const elevations = accessPointsOf(route).flatMap(({ elevationM }) => elevationM ?? []);
  return elevations.some(
    (from) => from + up >= (top ?? 0) && elevations.some((to) => Math.abs(from + up - down - to) <= MAX_CLIMB_GAP_M),
  );
}

/** Whether a line ends where it starts, so it doesn't show another end. */
function endsAtStart(line: readonly LinePoint[]): boolean {
  const [first, last] = [line[0], line[line.length - 1]];
  return first !== undefined && last !== undefined && distanceKm(first, last) <= SAME_PLACE_KM;
}

/** Two points next to each other are a click on the map, not a line: they show neither start nor end. */
const isStub = (line: readonly LinePoint[]) => line.length === 2 && endsAtStart(line);

/** Stated ascent and descent this far apart are those of a tour that ends elsewhere. */
const MAX_LOOP_DIFFERENCE_M = 100;

/** From one access point, the stated ascent and descent lead to another within this many meters of elevation. */
const MAX_CLIMB_GAP_M = 100;

/** Some loops are listed as traverses: «Circuit Fronalpstock > Chlingenstock depuis Stoos». */
function isDrawnLoop(route: Route, line: readonly LinePoint[]): boolean {
  const { height_diff_up: up, height_diff_down: down } = route;
  const endsElsewhere = up && down && Math.abs(up - down) > MAX_LOOP_DIFFERENCE_M;
  return endsAtStart(line) && !isStub(line) && !endsElsewhere && accessPointsOf(route).length < 2;
}

/**
 * Others are only described as one: as much up as down, and the text ends where they start. Each alone isn't enough:
 * «Boucle Stutzalp» goes from Splügen to Medels with 1300 m up and down, and a title's "loop" is as unreliable. With a
 * hut they mostly end there. In December 2026, 37 tours came back this way.
 */
function isDescribedLoop(route: Route, line: readonly LinePoint[]): boolean {
  const { height_diff_up: up, height_diff_down: down } = route;
  const endsElsewhere = line.length > 1 && !isStub(line) && !endsAtStart(line);
  return (
    Boolean(route.returns) &&
    Boolean(up) &&
    up === down &&
    !endsElsewhere &&
    accessPointsOf(route).length === 1 &&
    waypointsOf(route, HUTS).length === 0
  );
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

/** An end of the line this near a waypoint is that waypoint. */
const SAME_PLACE_KM = 0.2;
/** The line starts at most this far from the route's access point: often at the stop or the parking lot. */
const MAX_LINE_GAP_KM = 1.5;
/** Camptocamp's types of waypoints one can sleep at. */
const HUTS = ["hut", "gite", "shelter", "bivouac"] as const;
/** Tours that climb at a crag or waterfall, which often is all Camptocamp names. */
const CLIMBS: readonly TourActivity[] = ["rock_climbing", "ice_climbing", "mountaineering", "via_ferrata"];

/**
 * Where the route starts and ends: its access points. Where one is missing, the end of its line, else
 * its only hut, else the access point its crag's page names (`cragStarts`), else the crag of a climb. Never from its
 * title; what stays unknown is left out.
 */
function endsOf(
  route: Route,
  routeType: RouteType,
  points: readonly ImportedPoint[],
  line: readonly LinePoint[],
  places: NamedPlaces,
  cragStarts: ImportedEnd[],
): ImportedEnd[] {
  const access = accessPointsOf(route);
  if (access.length >= (routeType === "traverse" ? 2 : 1)) {
    return access;
  }
  const endAt = (id: string, name: string, { lon, lat, elevationM }: LinePoint): ImportedEnd => {
    const position = { lon, lat };
    const end = { externalId: `${route.document_id}-${id}`, name, elevationM, position };
    // As everywhere: swisstopo's place there, else Camptocamp's, else swisstopo's local name.
    if (!["place", undefined].includes(namedEnd(end, places).placeKind)) {
      return end;
    }
    const [near] = points
      .filter(
        (point) =>
          point.kind !== "crag" && point.kind !== "lake" && distanceKm(point.position, position) <= SAME_PLACE_KM,
      )
      .sort((a, b) => distanceKm(a.position, position) - distanceKm(b.position, position));
    return near ?? end;
  };
  const [first, last] = [line[0], line[line.length - 1]];
  const huts = points.filter((point) => point.kind === "hut");
  const [known] = access;

  if (routeType === "traverse") {
    if (first && last && line.length > 1 && !isStub(line)) {
      const drawn = [endAt("start", UNNAMED.start, first), endAt("end", UNNAMED.end, last)];
      if (!known) {
        return endsAtStart(line) ? drawn.slice(0, 1) : distinctEnds(drawn);
      }
      const [near, far] = drawn.toSorted(
        (a, b) => distanceKm(a.position, known.position) - distanceKm(b.position, known.position),
      );
      if (near && far && distanceKm(near.position, known.position) <= MAX_LINE_GAP_KM) {
        // A line back to where it started doesn't show the other end.
        return distanceKm(far.position, known.position) > MAX_LINE_GAP_KM ? [known, far] : [known];
      }
    }
    return huts.length <= 2 - access.length ? [...access, ...huts] : access;
  }

  if (first && last && line.length > 1) {
    // Drawn from the top down: the lower end is the start.
    const fromTop = first.elevationM !== null && last.elevationM !== null && last.elevationM < first.elevationM;
    return [endAt("start", UNNAMED.start, fromTop && distanceKm(first, last) > SAME_PLACE_KM ? last : first)];
  }
  const [hut] = huts;
  const isGoal = points.every((point) => point === hut || (point.elevationM ?? 0) <= (hut?.elevationM ?? 0));
  if (hut && huts.length === 1 && !isGoal) {
    return [hut];
  }
  if (cragStarts.length > 0) {
    return cragStarts;
  }
  return tourActivitiesOf(route.activities).some((activity) => CLIMBS.includes(activity))
    ? points.filter((point) => point.kind === "crag" || point.kind === "waterfall")
    : [];
}

/** Camptocamp's types of waypoints that are listed, and their kinds; the others say little about a tour. */
const KINDS = {
  summit: "summit",
  pass: "pass",
  hut: "hut",
  gite: "hut",
  shelter: "hut",
  bivouac: "hut",
  climbing_outdoor: "crag",
  waterfall: "waterfall",
  lake: "lake",
  bisse: "bisse",
  locality: "place",
} as const satisfies Record<string, PointKind>;

/** Two waypoints with one name and elevation are one place, listed as two types, also some way apart. */
const LISTED_TWICE = { km: 0.5, elevationM: 5 };

function isListedTwice(a: ImportedPlace, b: ImportedPlace): boolean {
  return (
    a.name === b.name &&
    a.elevationM !== null &&
    b.elevationM !== null &&
    Math.abs(a.elevationM - b.elevationM) <= LISTED_TWICE.elevationM &&
    distanceKm(a.position, b.position) <= LISTED_TWICE.km
  );
}

/** Which kind such a place keeps: a climb needs its crag or waterfall. */
const KEPT_KINDS: readonly PointKind[] = ["hut", "crag", "waterfall", "summit", "pass", "lake", "bisse", "place"];

/** A bisse is one point of a channel kilometers long, so it can lie far from where the route follows it. */
const MAX_PLACE_OFF_LINE_KM = 0.5;

/** Whether it is swisstopo's point, not Camptocamp's own. */
const isOfficial = ({ externalId }: ImportedPlace) => externalId.startsWith("place-");

function pointsOf(route: Route, line: readonly LinePoint[], places: NamedPlaces): ImportedPoint[] {
  const samples = line.length > 1 ? samplesAlong(line, 0.1) : [];
  const isOnRoute = ({ position }: ImportedPlace) =>
    samples.length === 0 || samples.some((sample) => distanceKm(sample, position) <= MAX_PLACE_OFF_LINE_KM);
  const points = waypointsOf(route, Object.keys(KINDS) as (keyof typeof KINDS)[])
    .map((waypoint) => ({ ...waypoint, kind: KINDS[waypoint.kind] }))
    .filter((point) => !isLocalPlace(point.kind) || isOnRoute(point))
    .map((point) => officialPoint(point, places) ?? point);
  // Two of its waypoints can be one of swisstopo's.
  const distinct = [...new Map(points.map((point) => [point.externalId, point])).values()];
  const kept: ImportedPoint[] = [];
  for (const point of distinct.toSorted((a, b) => KEPT_KINDS.indexOf(a.kind) - KEPT_KINDS.indexOf(b.kind))) {
    if (!kept.some((other) => isListedTwice(other, point))) {
      kept.push(point);
    }
  }
  return distinct.filter((point) => kept.includes(point));
}

function titleOf(locale: z.infer<typeof localeSchema>): string {
  const prefix = locale.title_prefix?.trim();
  const title = locale.title.trim();
  return prefix ? `${prefix}: ${title}` : title;
}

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

import { distanceKm, webMercatorToLonLat, type LonLat } from "../../geo";
import type { Sourced } from "../../sourced";
import type { HorizontalKm, ImportedLeg, ImportedPlace } from "../../tours/imported";
import type { NamedPlaces } from "../../tours/named-places";
import { TOUR_SOURCES } from "../../tours/sources";
import type { RouteType } from "../../tours/tour";
import { climbOrigin, isAtElevation } from "./climb-from";
import { NO_CRAGS, type Crags } from "./crag";
import { orderOf } from "./order";
import { lacksStart, placesOf, startHut } from "./places";
import { CLIMBS, gradeOf, routeSchema, tourActivitiesOf, waypointsOf, type Route } from "./record";

/**
 * Maps a Camptocamp route (`GET https://api.camptocamp.org/routes/<id>?cook=de`) to the
 * tours Gipfelfenster lists: one per tour type of the route. Routes that can't be used say
 * why, so the import can report its coverage.
 */

export type ExclusionReason =
  /** The record doesn't have the expected shape. */
  | "invalid"
  /** None of the activities the import lists (e.g. only paragliding). */
  | "no-tour-activity"
  /** Only the walk to a crag: not a tour, but the crag's climbs link it. */
  | "access-walk";

/**
 * One tour per tour type of the route (`ImportedLeg`). Its access points are the route's, and where
 * those are missing, what else tells where it starts or ends (`endsOf` in `places.ts`);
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

/** «Accès pédestre»: an entry for the walk from the parking lot to a crag, 145 in December 2026. */
const ACCESS_WALK = /acc[èe]s p[ée]destre/i;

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
  const found = placesOf(route, places, crags);
  const { routeType, accessPoints, points, listedPoints } = found;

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

  const waypointOrder = orderOf(route, locale, found, { ascentM, descentM });
  // The lowest point of a traverse is often where it ends, and then says nothing of its start.
  const inOrder =
    waypointOrder?.externalIds.filter((id) => accessPoints.some(({ externalId }) => externalId === id)) ?? [];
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
      approachUrl: CLIMBS.includes(activity) ? found.approachUrl : null,
    };
  });
  return { ok: true, tours, startFromCrag: found.startFromCrag };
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

function titleOf(locale: Route["locales"][number]): string {
  const prefix = locale.title_prefix?.trim();
  const title = locale.title.trim();
  return prefix ? `${prefix}: ${title}` : title;
}

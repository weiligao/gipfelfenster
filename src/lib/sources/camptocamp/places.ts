import { distanceKm } from "../../geo";
import { distinctEnds, type ImportedEnd, type ImportedPlace, type ImportedPoint } from "../../tours/imported";
import { samplesAlong, type LinePoint } from "../../tours/line";
import {
  END_KM,
  isSimilar,
  namedEnd,
  officialPoint,
  UNNAMED,
  waypointsAlong,
  type NamedPlaces,
} from "../../tours/named-places";
import type { RouteType } from "../../tours/tour";
import { isLocalPlace, type PointKind } from "../../tours/waypoint-kinds";
import type { Crags } from "./crag";
import { dashEnds, titleEnds } from "./direction";
import { accessPointsOf, CLIMBS, HUTS, tourActivitiesOf, waypointsOf, type Route } from "./record";

/** Where a Camptocamp route starts and ends, and what it passes. */

export interface RoutePlaces {
  routeType: RouteType;
  accessPoints: ImportedEnd[];
  /** What it passes, with swisstopo's places along its line. */
  points: ImportedPoint[];
  /** Of these, those Camptocamp lists. */
  listedPoints: ImportedPoint[];
  /** The page on the way to its crag. */
  approachUrl: string | null;
  /** Whether only the page of its crag says where it starts. */
  startFromCrag: boolean;
}

/** `crags`: what the pages of the crags say that a route without a start names (`lacksStart`). */
export function placesOf(route: Route, places: NamedPlaces, crags: Crags): RoutePlaces {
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
  return {
    routeType,
    accessPoints,
    points,
    listedPoints,
    approachUrl,
    startFromCrag: cragStarts.length > 0 && found === cragStarts,
  };
}

/** Whether a route is a climb with neither an access point nor a line, so that its crag may tell the start. */
export function lacksStart(route: Route): boolean {
  return (
    tourActivitiesOf(route.activities).some((activity) => CLIMBS.includes(activity)) &&
    accessPointsOf(route).length === 0 &&
    (route.geometry?.geom_detail ?? []).length < 2
  );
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
export function startHut(route: Route, title: string, places: NamedPlaces): ImportedPlace | null {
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

/** An end of the line this near a waypoint is that waypoint. */
const SAME_PLACE_KM = 0.2;
/** The line starts at most this far from the route's access point: often at the stop or the parking lot. */
const MAX_LINE_GAP_KM = 1.5;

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

import { distanceKm, type LonLat } from "../geo";
import { HIGH_PLACES, unknownEnd } from "./ends";
import type { Tour } from "./loaded";
import { isClimb } from "./tour";
import { areVariants, knownTarget, startsAtTarget } from "./variants";
import type { PointKind } from "./waypoint-kinds";

/**
 * The tours one can do right before or after another: the stages next to it in its signposted route, and where it
 * starts or ends at a hut, summit or pass without a stop, the tours that lead there or on; for a tour to such a hut and
 * back also those that start there. Whether that is one day or several is for the user to decide.
 */

/** The sources place the same hut up to this far apart. */
const MAX_PLACE_KM = 0.15;
const MAX_PLACE_M = 30;

export interface Place {
  name: string;
  kind: PointKind | null;
  position: LonLat;
  elevationM: number | null;
}

export interface Connection {
  /** "both": the same tours lead there and back; "descent": other ways down from where the tour leads. */
  relation: "before" | "after" | "both" | "descent";
  place: string;
  /** Whether one can stay there overnight. */
  isHut: boolean;
  tours: Tour[];
}

export interface Series {
  name: string;
  stages: { number: number; title: string; tour: Tour }[];
}

export function samePlace(a: Place | null | undefined, b: Place): boolean {
  return (
    !!a &&
    (a.elevationM === null || b.elevationM === null || Math.abs(a.elevationM - b.elevationM) <= MAX_PLACE_M) &&
    distanceKm(a.position, b.position) <= MAX_PLACE_KM
  );
}

/** Whether a tour can be done so that it ends at `place`, or starts there. A loop from there does neither. */
function passage(tour: Tour, place: Place): { ends: boolean; starts: boolean } {
  const [start, end] = tour.accessPoints;
  const fromThere = samePlace(start, place);
  if (tour.routeType === "round-trip") {
    const there = !fromThere && samePlace(knownTarget(tour), place);
    return { ends: there, starts: there };
  }
  const toThere = samePlace(end ?? knownTarget(tour), place);
  if (fromThere === toThere) {
    return { ends: false, starts: false };
  }
  return { ends: toThere || !tour.oneWay, starts: fromThere || (!tour.oneWay && end !== undefined) };
}

type End = Tour["accessPoints"][number];

/** Whether one gets to a start or end only on foot, by another tour. */
const isOpen = (end: End | undefined) => !!end && end.remote !== null && HIGH_PLACES.has(end.kind);

/** Whether a tour starts at the hut at `place`, also a loop from there: one can do it after a night. */
function startsAtHut(tour: Tour, place: Place): boolean {
  const isThere = (end: End | undefined) => isOpen(end) && samePlace(end, place);
  return (
    place.kind === "hut" &&
    (tour.routeType === "round-trip"
      ? isThere(tour.accessPoints[0])
      : tour.accessPoints.some(isThere) && passage(tour, place).starts)
  );
}

/** Those with a stop first, so one gets there or home, then the easiest. */
function inOrder(tours: Tour[]): Tour[] {
  const remote = (tour: Tour) => (tour.accessPoints.some(({ stops }) => stops.length > 0) ? 0 : 1);
  const rank = (tour: Tour) => tour.grade?.rank ?? Number.MAX_VALUE;
  return tours.sort((a, b) => remote(a) - remote(b) || rank(a) - rank(b) || a.id - b.id);
}

/** The tours that lead to where `tour` starts, or on from where it ends, if there is no stop. */
export function connections(tour: Tour, tours: readonly Tour[]): Connection[] {
  if (isClimb(tour.activity)) {
    return [];
  }
  const others = tours.filter(
    (other) => other.id !== tour.id && other.activity === tour.activity && !areVariants(tour, other),
  );
  const at = (place: Place, way: "ends" | "starts") => inOrder(others.filter((other) => passage(other, place)[way]));
  const onFrom = (place: Place) =>
    inOrder(others.filter((other) => passage(other, place).starts || startsAtHut(other, place)));
  const found: Connection[] = [];
  const add = (relation: Connection["relation"], place: Place, there: Tour[]) => {
    if (there.length > 0) {
      found.push({ relation, place: place.name, isHut: place.kind === "hut", tours: there });
    }
  };
  const [start, end] = tour.accessPoints;
  const target = knownTarget(tour);
  const isDescent = startsAtTarget(tour);
  const before = start && (isOpen(start) || isDescent) ? at(start, "ends") : [];
  if (tour.routeType === "round-trip") {
    if (start && isOpen(start)) {
      const after = at(start, "starts");
      if (before.map(({ id }) => id).join() === after.map(({ id }) => id).join()) {
        add("both", start, before);
      } else {
        add("before", start, before);
        add("after", start, after);
      }
    }
  } else {
    if (start) {
      add("before", start, before);
    }
    if (end && isOpen(end)) {
      add("after", end, onFrom(end));
    }
  }
  if (target && !isDescent && !samePlace(end, target)) {
    if (unknownEnd(tour) === "descent") {
      add("after", target, onFrom(target));
    } else {
      // Only a tour there and back can end at its target for the night (`usesOf` in combined.ts).
      if (tour.routeType === "round-trip" && !samePlace(start, target)) {
        add("after", target, inOrder(others.filter((other) => startsAtHut(other, target) && !startsAtTarget(other))));
      }
      add("descent", target, at(target, "starts").filter(startsAtTarget));
    }
  }
  return found;
}

/** A page of a stage of a signposted route at SchweizMobil. */
const STAGE_PAGE = /^(.*\/route-[^/]+)\/etappe-(\d+)$/;

/** The stages of `route` a tour is, also as another route's: several routes can share one. */
function stagesIn({ sources, alsoAt, title }: Tour) {
  return [{ url: sources[0].url, title }, ...alsoAt].flatMap((page) => {
    const [, route, number] = STAGE_PAGE.exec(page.url) ?? [];
    return route ? [{ route, number: Number(number), title: page.title }] : [];
  });
}

/** The signposted routes a tour is a stage of, each with all its stages in order. */
export function seriesOf(tour: Tour, tours: readonly Tour[]): Series[] {
  const own = new Map(stagesIn(tour).map((stage) => [stage.route, stage]));
  return [...own.values()].map(({ route, title }) => ({
    // "Via Alpina, Etappe 1: Vaduz – Sargans"
    name: title.split(", Etappe ")[0] ?? title,
    stages: tours
      .flatMap((other) =>
        stagesIn(other)
          .filter((stage) => stage.route === route)
          .map((stage) => ({
            number: stage.number,
            title: stage.title.slice(stage.title.indexOf(": ") + 2),
            tour: other,
          })),
      )
      .sort((a, b) => a.number - b.number || a.tour.id - b.tour.id),
  }));
}

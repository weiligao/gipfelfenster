import { isOnTheWay } from "./ends";
import { journeyEnds } from "./journey-ends";
import type { Tour } from "./loaded";
import { isClimb } from "./tour";
import { samePlace, usesOf, type Place, type Use } from "./uses";
import { areVariants, knownTarget } from "./variants";

/**
 * The tours one can do right before or after another: the stages next to it in its signposted route, and the tours that
 * end where it starts or start where it ends, if that is a place to go on from (`goesOnFrom`). Whether that is one day
 * or several is for the user to decide.
 */

export interface Connection {
  /** "both": the same tours lead there and on from there. */
  relation: "before" | "after" | "both";
  place: string;
  tours: Tour[];
}

export interface Series {
  name: string;
  stages: { number: number; title: string; tour: Tour }[];
}

/** Those with a stop first, so one gets there or home, then the easiest. */
function inOrder(tours: Tour[]): Tour[] {
  const remote = (tour: Tour) => (journeyEnds(tour).some(({ stops }) => stops.length > 0) ? 0 : 1);
  const rank = (tour: Tour) => tour.grade?.rank ?? Number.MAX_VALUE;
  return tours.sort((a, b) => remote(a) - remote(b) || rank(a) - rank(b) || a.id - b.id);
}

/**
 * Whether tours are listed at a place where `tour` starts or ends: at a hut, summit or pass without a stop right there, and where
 * the tour leads. In a village, at a station, at a pass with a bus or at an inn on a road, which the data has as a hut,
 * one travels on, and the tours there have nothing else in common. A loop from such a pass doesn't lead there, even if
 * it is its highest place.
 */
function goesOnFrom(tour: Tour, place: Place): boolean {
  const end = tour.accessPoints.find((each) => samePlace(each, place));
  if (end && isOnTheWay(end)) {
    return true;
  }
  const isLoop = tour.routeType === "round-trip" && end !== undefined;
  return !isLoop && samePlace(knownTarget(tour), place);
}

/** The places in `after` one can go on from, each with the tours that start there, and the same for `before` and those that end there. */
function connectionsAt(
  before: { tour: Tour; place: Place | null },
  after: { tour: Tour; places: readonly (Place | null)[] },
  tours: readonly Tour[],
): Connection[] {
  const at = (tour: Tour, place: Place, way: "from" | "to") =>
    tours.filter(
      (other) =>
        other.id !== tour.id &&
        other.activity === tour.activity &&
        !areVariants(tour, other) &&
        usesOf(other).some((use) => samePlace(use[way], place)),
    );
  const start = before.place && goesOnFrom(before.tour, before.place) ? before.place : null;
  const toStart = start ? at(before.tour, start, "to") : [];
  const onward = after.places.flatMap((place) =>
    place && goesOnFrom(after.tour, place) ? [{ place, there: at(after.tour, place, "from") }] : [],
  );
  // Where one comes back to the start, most tours can come before as well as after: those are listed once.
  const back = start ? onward.find(({ place }) => samePlace(start, place)) : undefined;
  const both = back ? toStart.filter((tour) => back.there.includes(tour)) : [];
  const without = (listed: readonly Tour[]) => listed.filter((tour) => !both.includes(tour));
  const found = [
    ...(start
      ? [
          { relation: "before" as const, place: start, there: without(toStart) },
          { relation: "both" as const, place: start, there: both },
        ]
      : []),
    ...onward.map(({ place, there }) => ({
      relation: "after" as const,
      place,
      there: place === back?.place ? without(there) : there,
    })),
  ];
  return found.flatMap(({ relation, place, there }) =>
    there.length > 0 ? [{ relation, place: place.name, tours: inOrder(there) }] : [],
  );
}

/** Where a tour can end that goes the usual way, or only up. */
const endsOf = (tour: Tour) =>
  usesOf(tour)
    .filter(({ way }) => way === "whole" || way === "up")
    .map(({ to }) => to);

/** The tours that end where `tour` starts, and those that start where it ends. A tour there and back can also end at its target. */
export function connections(tour: Tour, tours: readonly Tour[]): Connection[] {
  return isClimb(tour.activity)
    ? []
    : connectionsAt({ tour, place: tour.accessPoints[0] ?? null }, { tour, places: endsOf(tour) }, tours);
}

/** What can come before the first stage and after the last, as they are done here. */
export function openConnections(first: Tour, last: Tour, uses: readonly Use[], tours: readonly Tour[]): Connection[] {
  if (isClimb(first.activity)) {
    return [];
  }
  const use = uses.at(-1);
  return connectionsAt(
    { tour: first, place: uses[0]?.from ?? null },
    { tour: last, places: use?.way === "whole" ? endsOf(last) : [use?.to ?? null] },
    tours,
  );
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

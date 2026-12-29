import { distanceKm, type LonLat } from "../geo";
import { isOnTheWay } from "./ends";
import { journeyEnds, traverseEnds } from "./journey-ends";
import type { Tour } from "./loaded";
import { isClimb } from "./tour";
import { areVariants, knownTarget } from "./variants";

/**
 * The tours one can do right before or after another: those that end where it starts or start where it ends, if that is a
 * place to go on from (`goesOnFrom`), and the stages next to it in its signposted routes. Whether that is one day or several is for the user to decide.
 */

/** The sources put the same place up to this far apart. */
const MAX_PLACE_KM = 0.15;
const MAX_PLACE_M = 30;

interface Place {
  position: LonLat;
  elevationM: number | null;
}

const samePlace = (a: Place, b: Place) =>
  (a.elevationM === null || b.elevationM === null || Math.abs(a.elevationM - b.elevationM) <= MAX_PLACE_M) &&
  distanceKm(a.position, b.position) <= MAX_PLACE_KM;

const known = (places: readonly (Place | null)[]) => places.filter((place) => place !== null);

/** A tour there and back can also start at its target: only the way down. */
function startsOf(tour: Tour): Place[] {
  const [start] = traverseEnds(tour.accessPoints);
  return known(tour.routeType === "round-trip" ? [start, knownTarget(tour)] : [start]);
}

/**
 * A tour there and back can also end at its target, which comes first: one more often goes on from there.
 * A traverse goes only the way it is described; one whose end isn't known ends at its target.
 */
function endsOf(tour: Tour): Place[] {
  const [start, end] = traverseEnds(tour.accessPoints);
  const target = knownTarget(tour);
  return known(tour.routeType === "round-trip" ? [target, start] : [end ?? target]);
}

/**
 * Whether tours are listed at a place where `tour` starts or ends: at a hut, summit or pass without a stop right there,
 * and where the tour leads. In a village, at a station, at a pass with a bus or at an inn on a road, which the data has
 * as a hut, one travels on, and the tours there have nothing else in common. A loop from such a pass doesn't lead there,
 * even if it is its highest place.
 */
function goesOnFrom(tour: Tour, place: Place): boolean {
  const end = tour.accessPoints.find((each) => samePlace(each, place));
  if (end && isOnTheWay(end)) {
    return true;
  }
  const isLoop = tour.routeType === "round-trip" && end !== undefined;
  const target = knownTarget(tour);
  return !isLoop && target !== null && samePlace(target, place);
}

/** Those that lead on from `place` or there from elsewhere before the loops from it, then those with a stop, then the easiest. */
function inOrder(tours: readonly Tour[], place: Place): Tour[] {
  const loop = ({ routeType, accessPoints: [start] }: Tour) =>
    routeType === "round-trip" && start && samePlace(start, place) ? 1 : 0;
  const remote = (tour: Tour) => (journeyEnds(tour).some(({ stops }) => stops.length > 0) ? 0 : 1);
  const rank = ({ grade }: Tour) => grade?.rank ?? Number.MAX_VALUE;
  return tours.toSorted((a, b) => loop(a) - loop(b) || remote(a) - remote(b) || rank(a) - rank(b) || a.id - b.id);
}

/** A page of a stage of a signposted route at SchweizMobil. */
const STAGE_PAGE = /^(.*\/route-[^/]+)\/etappe-(\d+)$/;

/** The stages a tour is, also as another route's: several routes can share one. */
const stagesIn = ({ sources, alsoAt }: Tour) =>
  [sources[0], ...alsoAt].flatMap(({ url }) => {
    const [, route, number] = STAGE_PAGE.exec(url) ?? [];
    return route ? [{ route, number: Number(number) }] : [];
  });

/** The stages before and after a tour in its signposted routes, which can start a little way from where the last one ended. */
function numberedStages(tour: Tour, tours: readonly Tour[]): { previous: Tour[]; next: Tour[] } {
  const beside = stagesIn(tour).map((own) => {
    const stages = tours
      .flatMap((other) =>
        stagesIn(other).flatMap(({ route, number }) => (route === own.route ? [{ number, tour: other }] : [])),
      )
      .sort((a, b) => a.number - b.number || a.tour.id - b.tour.id);
    return {
      previous: stages.findLast(({ number }) => number < own.number),
      next: stages.find(({ number }) => number > own.number),
    };
  });
  return {
    previous: beside.flatMap(({ previous }) => previous?.tour ?? []),
    next: beside.flatMap(({ next }) => next?.tour ?? []),
  };
}

/** The previous and the next stages of `tour` among `tours`, without its variants; none for a climb. */
export function stagesBeside(tour: Tour, tours: readonly Tour[]): { previous: Tour[]; next: Tour[] } {
  if (isClimb(tour.activity)) {
    return { previous: [], next: [] };
  }
  const others = tours.filter(
    (other) => other.id !== tour.id && other.activity === tour.activity && !areVariants(tour, other),
  );
  const at = (places: readonly Place[], placesOf: (other: Tour) => Place[]) =>
    places
      .filter((place) => goesOnFrom(tour, place))
      .flatMap((place) =>
        inOrder(
          others.filter((other) => placesOf(other).some((each) => samePlace(each, place))),
          place,
        ),
      );
  const [start] = traverseEnds(tour.accessPoints);
  const numbered = numberedStages(tour, tours);
  return {
    previous: [...new Set([...numbered.previous, ...at(start ? [start] : [], endsOf)])],
    next: [...new Set([...numbered.next, ...at(endsOf(tour), startsOf)])],
  };
}

import { distanceKm } from "../../geo";
import type { ImportedLeg, ImportedPlace } from "../../tours/imported";
import { isBackwards, orderAlongLine, orderByDistance } from "../../tours/route-order";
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
import type { RoutePlaces } from "./places";
import { namedWaypointsOf, type Route } from "./record";

/** In which order one does a Camptocamp route's places, which it lists in none, and which way a traverse goes. */

export function orderOf(
  route: Route,
  locale: Route["locales"][number],
  { routeType, accessPoints, points }: RoutePlaces,
  { ascentM, descentM }: Climb,
): ImportedLeg["waypointOrder"] {
  const line = route.geometry?.geom_detail;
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
  return waypointOrder;
}

interface Climb {
  ascentM: number | null;
  descentM: number | null;
}

/** How far a waypoint may be from the place of the tour that stands for it: its stop, or swisstopo's point. */
const SAME_END_KM = 1;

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
  climb: Climb,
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

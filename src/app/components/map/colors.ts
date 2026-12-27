/**
 * The colors of a tour's route and its variants on the map, at most seven, the most different ones first.
 * Searched by computer (December 2026): any two also differ with red, green and blue color blindness. None is blue,
 * like the map's water, or as dark as its paths, and each has at least 4.5:1 to white, the lines' edge and the
 * numbers. The numbers tell the routes apart without color.
 */
const ROUTE_COLORS = ["#440099", "#007700", "#9900ee", "#bb2277", "#661144", "#554400", "#6655aa"] as const;

/** How a route is marked on the map and in the card. */
export interface RouteMark {
  number: number;
  color: string;
}

/** The number and color of each stage of a tour, in this order. */
export function stageMarks(ids: readonly number[]): ReadonlyMap<number, RouteMark> {
  return new Map(
    [...new Set(ids)].map((id, i) => [
      id,
      { number: i + 1, color: ROUTE_COLORS[i % ROUTE_COLORS.length] ?? ROUTE_COLORS[0] },
    ]),
  );
}

/** Each route's number and color, the same whichever of them is chosen. */
export function routeMarks(ids: readonly number[]): ReadonlyMap<number, RouteMark> {
  return stageMarks(ids.toSorted((a, b) => a - b));
}

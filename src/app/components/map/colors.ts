import { shownWith } from "@/lib/tours/variant-group";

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

const colorAt = (index: number) => ROUTE_COLORS[index % ROUTE_COLORS.length] ?? ROUTE_COLORS[0];

/** The number and color of each stage of a tour, in this order. */
export function stageMarks(ids: readonly number[]): ReadonlyMap<number, RouteMark> {
  return new Map([...new Set(ids)].map((id, i) => [id, { number: i + 1, color: colorAt(i) }]));
}

/** The number and color of each route shown with the tour `id`: the same whichever of them is chosen. */
export function routeMarks(id: number, group: readonly number[]): ReadonlyMap<number, RouteMark> {
  return new Map(shownWith(id, group).map((route, i) => [route.id, { number: route.number, color: colorAt(i) }]));
}

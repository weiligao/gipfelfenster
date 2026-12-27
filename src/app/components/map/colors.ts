/**
 * The colors of a tour's route and its variants on the map, at most seven. None is blue, like the map's
 * water, or as light as its roads; each has at least 4.5:1 to white, the lines' edge and the card.
 */
const ROUTE_COLORS = ["#6d28d9", "#b84a00", "#c2006b", "#16703a", "#6b4423", "#00707a", "#2b2b2b"] as const;

/** Each route's color, the same whichever of them is chosen. */
export function routeColors(ids: readonly number[]): ReadonlyMap<number, string> {
  const inOrder = ids.toSorted((a, b) => a - b);
  return new Map(inOrder.map((id, i) => [id, ROUTE_COLORS[i % ROUTE_COLORS.length] ?? ROUTE_COLORS[0]]));
}

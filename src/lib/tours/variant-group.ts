import type { Tour } from "./loaded";
import { isClimb } from "./tour";

/** The variants on the map at once, the chosen one included: it has a color for each (`ROUTE_COLORS`). */
export const MAX_ON_MAP = 7;

/**
 * A tour and its variants in an order that doesn't depend on which of them is chosen, so each keeps its number: from
 * west to east by their start, climbs from the easiest.
 */
export function inGroupOrder(tours: readonly Tour[]): Tour[] {
  const place = ({ activity, grade, accessPoints: [start] }: Tour) =>
    (isClimb(activity) ? grade?.rank : start?.position.lon) ?? Number.MAX_VALUE;
  return tours.toSorted((a, b) => place(a) - place(b) || a.id - b.id);
}

/**
 * Those of a group shown together with `id`, each with its number in the whole group. A larger group is split into
 * parts of about the same size, the same ones whichever tour of a part is chosen.
 */
export function shownWith(id: number, group: readonly number[]): { id: number; number: number }[] {
  const parts = Math.ceil(group.length / MAX_ON_MAP);
  const partOf = (index: number) => Math.floor((index * parts) / group.length);
  const own = partOf(group.indexOf(id));
  return group.flatMap((other, index) => (partOf(index) === own ? [{ id: other, number: index + 1 }] : []));
}

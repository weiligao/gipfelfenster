import type { Tour } from "./loaded";

/** The variants on the map at once, the chosen one included: it has a color for each (`ROUTE_COLORS`). */
export const MAX_ON_MAP = 7;

/**
 * A tour and its variants in an order that doesn't depend on which of them is chosen, so each keeps its number: the
 * easiest first, those of the same grade from west to east by their start, those without a grade last.
 */
export function inGroupOrder(tours: readonly Tour[]): Tour[] {
  const rank = ({ grade }: Tour) => grade?.rank ?? Number.MAX_VALUE;
  const east = ({ accessPoints: [start] }: Tour) => start?.position.lon ?? Number.MAX_VALUE;
  return tours.toSorted((a, b) => rank(a) - rank(b) || east(a) - east(b) || a.id - b.id);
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

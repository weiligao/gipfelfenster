import type { Tour } from "./loaded";

/** The variants on the map at once, the chosen one included, and the previous or next stages: it has a color for each (`ROUTE_COLORS`). */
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

type Part = { id: number; number: number }[];

/** A group in parts of about the same size, as many as the map shows at once at most, each tour with its number in the whole group. */
export function partsOf(group: readonly number[]): Part[] {
  const count = Math.ceil(group.length / MAX_ON_MAP);
  const parts = Array.from({ length: count }, (): Part => []);
  group.forEach((id, index) => parts[Math.floor((index * count) / group.length)]?.push({ id, number: index + 1 }));
  return parts;
}

/** The part of a group shown together with `id`: the same one whichever of its tours is chosen. */
export const shownWith = (id: number, group: readonly number[]): Part =>
  partsOf(group).find((part) => part.some((tour) => tour.id === id)) ?? [];

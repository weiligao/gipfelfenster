/**
 * What a visitor marks tours as, saved in their account (src/server/favorites.ts) by our ID of the tour. A tour has at
 * most one mark: a favorite comes first in the list, a hidden one is left out.
 */
export type Mark = "favorites" | "hidden";

/** At most this many of each per account. The favorites page shows all of them on every day. */
export const MAX_MARKS: Record<Mark, number> = { favorites: 100, hidden: 1000 };

/** The highest ID the database's column holds. */
export const MAX_TOUR_ID = 2 ** 31 - 1;

/** The tour's ID from an address, or null. */
export function tourIdFrom(value: string | null): number | null {
  const id = value !== null && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  return id !== null && id <= MAX_TOUR_ID ? id : null;
}

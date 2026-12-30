/** Favorite tours, saved in the visitor's account (src/server/favorites.ts), by our ID of the tour. */

/** At most this many favorites per account. */
export const MAX_FAVORITES = 100;

/** The highest ID the database's column holds. */
export const MAX_TOUR_ID = 2 ** 31 - 1;

/** The tour's ID from an address, or null. */
export function tourIdFrom(value: string | null): number | null {
  const id = value !== null && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  return id !== null && id <= MAX_TOUR_ID ? id : null;
}

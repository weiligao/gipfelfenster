/**
 * What a tour is, whichever source it comes from. Code under `src/lib/sources/<source>/`
 * maps a source's records to these; everything under `tours/` works on them only.
 */

/**
 * Every activity a tour can have. The first two follow Camptocamp's names; "mountaineering"
 * covers its `mountain_climbing` and `snow_ice_mixed` (alpine tours, graded alike).
 */
export const TOUR_ACTIVITIES = [
  "skitouring",
  "snowshoeing",
  "hiking",
  "via_ferrata",
  "mountaineering",
  "rock_climbing",
  "ice_climbing",
  "mountain_biking",
] as const;

export type TourActivity = (typeof TOUR_ACTIVITIES)[number];

/**
 * round-trip: back to the start (out and back, or a loop), so the end stop is the start stop.
 * traverse: ends elsewhere. Camptocamp doesn't say which access point is the start, so
 * the travel-time step tries both directions.
 */
export type RouteType = "round-trip" | "traverse";

/** How a tour's ascent and descent were obtained: as the source states them, or read from its line. */
export const CLIMB_METHODS = ["stated", "calculated"] as const;

export type ClimbMethod = (typeof CLIMB_METHODS)[number];

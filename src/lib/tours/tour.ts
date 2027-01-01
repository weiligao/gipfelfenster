/**
 * What a tour is, whichever source it comes from. Code under `src/lib/sources/<source>/`
 * maps a source's records to these; everything under `tours/` works on them only.
 */

/**
 * Every activity a tour can have, in the order the pages list them. Ski and snowshoe tours follow Camptocamp's names; "mountaineering"
 * covers its `mountain_climbing` and `snow_ice_mixed` (alpine tours, graded alike).
 */
export const TOUR_ACTIVITIES = [
  "hiking",
  "mountaineering",
  "via_ferrata",
  "rock_climbing",
  "skitouring",
  "snowshoeing",
  "winter_hiking",
  "cross_country_skiing",
  "ice_climbing",
  "cycling",
  "mountain_biking",
] as const;

export type TourActivity = (typeof TOUR_ACTIVITIES)[number];

/** Whether it is a climb at a crag, a face or an icefall: others there are climbs of their own, not variants. */
export const isClimb = (activity: TourActivity) => activity === "rock_climbing" || activity === "ice_climbing";

/**
 * round-trip: back to the start (out and back, or a loop), so the end stop is the start stop.
 * traverse: ends elsewhere. Camptocamp doesn't say which access point is the start, so
 * the travel-time step tries both directions.
 */
export type RouteType = "round-trip" | "traverse";

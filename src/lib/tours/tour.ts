/**
 * What a tour is, whichever source it comes from. Code under `src/lib/sources/<source>/`
 * maps a source's records to these; everything under `tours/` works on them only.
 */

export type TourActivity = "skitouring" | "snowshoeing";

/**
 * round-trip: back to the start (out and back, or a loop), so the end stop is the start stop.
 * traverse: ends elsewhere. Camptocamp doesn't say which access point is the start, so
 * the travel-time step tries both directions.
 */
export type RouteType = "round-trip" | "traverse";

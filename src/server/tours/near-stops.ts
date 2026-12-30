import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { stops } from "@/server/db/schema";

/** How many stops around a place its rules look at. */
const NEAREST = 8;

/** A query for the timed stops nearest to `node`, a row of `nodes` in the query around it: `distance` is in meters. */
export const nearestTimedStops = (node: SQL): SQL => sql`
  SELECT * FROM (
    SELECT id, elevation_m, position, round(ST_Distance(position::geography, ${node}.position::geography))::int AS distance
    FROM (
      -- By degrees, which the index can: some more than needed, as a degree is shorter from west to east.
      SELECT id, elevation_m, position FROM ${stops} AS timed WHERE has_timetable
      ORDER BY position <-> ${node}.position LIMIT ${2 * NEAREST}::int
    ) AS around
  ) AS measured
  ORDER BY distance, id LIMIT ${NEAREST}::int`;

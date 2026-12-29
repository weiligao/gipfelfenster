import "server-only";
import { DatabaseSync } from "node:sqlite";
import {
  parseRoutes,
  SWISSTOPO_FILES,
  type SwisstopoFile,
  type SwisstopoRoute,
} from "@/lib/sources/swisstopo-routes/tour";

/**
 * Reads the routes with a page in the SAC's route portal from one of swisstopo's GeoPackages, an SQLite
 * file. A missing table or column throws.
 */
export function readSwisstopoRoutes(file: SwisstopoFile, path: string): SwisstopoRoute[] {
  const { table, hasDescentTime } = SWISSTOPO_FILES[file];
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    const rows = database
      .prepare(
        `SELECT sacid, name, name_de, name_fr, name_it, name_en, target_name, target_altitude, ascent_altitude,
           descent_altitude, ascent_time, ${hasDescentTime ? "descent_time" : "NULL AS descent_time"}, difficulty_de,
           url_sac_de, geom
         FROM ${table} WHERE url_sac_de IS NOT NULL ORDER BY sacid`,
      )
      .all();
    return parseRoutes(file, rows);
  } finally {
    database.close();
  }
}

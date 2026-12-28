import "server-only";
import { DatabaseSync } from "node:sqlite";

/**
 * Reads the snowshoe trails of ASTRA's GeoPackage, an SQLite file, with the columns that the import maps
 * (`src/lib/sources/astra-winter-trails/trail.ts`). A missing table or column throws.
 */
export function readSnowshoeTrails(path: string): unknown[] {
  const file = new DatabaseSync(path, { readOnly: true });
  try {
    return file
      .prepare(
        `SELECT NrR_ID, NrR, NameR, BeschreibR, AOrt, ZOrt, Richtung, HoeheAufR, HoeheAbR, HoeheMaxR, TechnikR,
           ChmURL_de, geom
         FROM Schneeschuhwanderwege ORDER BY fid`,
      )
      .all();
  } finally {
    file.close();
  }
}

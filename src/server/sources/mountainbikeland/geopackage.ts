import "server-only";
import { DatabaseSync } from "node:sqlite";

/**
 * Reads the tables of ASTRA's Mountainbikeland GeoPackage, an SQLite file, that the import maps
 * (`src/lib/sources/mountainbikeland/stage.ts`): the routes without their lines, the
 * stages with theirs. A missing table or column throws.
 */
export function readMountainbikeland(path: string): { routes: unknown[]; stages: unknown[] } {
  const file = new DatabaseSync(path, { readOnly: true });
  try {
    return {
      routes: file.prepare("SELECT NrR, NameR, Richtung FROM Route").all(),
      stages: file
        .prepare(
          `SELECT NrR, NrEtappe, Abwicklung, HoeheAufE, HoeheAbE, NameS, NameZ, TechnikE, geom
           FROM Etappe ORDER BY fid`,
        )
        .all(),
    };
  } finally {
    file.close();
  }
}

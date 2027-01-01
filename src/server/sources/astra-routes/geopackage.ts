import "server-only";
import { DatabaseSync } from "node:sqlite";
import type { AstraRows } from "@/lib/sources/astra-routes/stage";

/**
 * Reads the tables of one of ASTRA's GeoPackages, an SQLite file, that the import maps
 * (`src/lib/sources/astra-routes/stage.ts`): the routes without their lines, the
 * stages and the network's pieces with theirs. A missing table or column throws.
 */
export function readAstraRoutes(path: string): AstraRows {
  const file = new DatabaseSync(path, { readOnly: true });
  try {
    return {
      routes: file.prepare("SELECT NrR, NameR, Typ_TR, Richtung FROM Route").all(),
      stages: file
        .prepare(
          `SELECT NrR, NrEtappe, Abwicklung, HoeheAufE, HoeheAbE, DistanzE, ZeitStZiE, ZeitZiStE,
             NameS, NameZ, TechnikE, KonditionE, geom
           FROM Etappe ORDER BY fid`,
        )
        .all(),
      ways: file.prepare("SELECT BelagTLM, IsSTrail, VerkehrM, geom FROM Weg").all(),
    };
  } finally {
    file.close();
  }
}

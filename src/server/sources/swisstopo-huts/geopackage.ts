import "server-only";
import { DatabaseSync } from "node:sqlite";
import type { WebsiteEntry } from "@/lib/places/links";
import { parseSacHuts } from "@/lib/sources/swisstopo-huts/huts";

/** Reads the huts with a page at the SAC from swisstopo's GeoPackage, an SQLite file. A missing table or column throws. */
export function readSacHuts(path: string): WebsiteEntry[] {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    return parseSacHuts(
      database
        .prepare("SELECT name, url_sac_de, geom FROM accomodation_winter_2056 WHERE url_sac_de IS NOT NULL")
        .all(),
    );
  } finally {
    database.close();
  }
}

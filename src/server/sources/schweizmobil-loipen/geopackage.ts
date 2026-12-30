import "server-only";
import { DatabaseSync } from "node:sqlite";
import { TRAIL_COLUMNS } from "@/lib/sources/schweizmobil-loipen/trail";

/** Reads the trails of SchweizMobil's GeoPackage, an SQLite file. A missing table or column throws. */
export function readTrails(path: string): unknown[] {
  const file = new DatabaseSync(path, { readOnly: true });
  try {
    return file.prepare(`SELECT ${TRAIL_COLUMNS.join(", ")} FROM Route ORDER BY fid`).all();
  } finally {
    file.close();
  }
}

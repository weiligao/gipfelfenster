import "server-only";
import { DatabaseSync } from "node:sqlite";
import { TRAIL_COLUMNS, type TrailSource } from "@/lib/sources/astra-winter-trails/trail";

const TABLES: Record<TrailSource, string> = {
  snowshoe_trails: "Schneeschuhwanderwege",
  winter_trails: "Winterwanderwege",
};

/**
 * Reads the trails of one of ASTRA's GeoPackages, an SQLite file, with the columns that the import maps
 * (`src/lib/sources/astra-winter-trails/trail.ts`). A missing table or column throws.
 */
export function readTrails(source: TrailSource, path: string): unknown[] {
  const file = new DatabaseSync(path, { readOnly: true });
  try {
    return file.prepare(`SELECT ${TRAIL_COLUMNS[source].join(", ")} FROM ${TABLES[source]} ORDER BY fid`).all();
  } finally {
    file.close();
  }
}

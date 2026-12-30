/**
 * Import of ASTRA's signposted snowshoe and winter hiking trails, run monthly and on demand by
 * .github/workflows/import-snowshoe-trails.yml and import-winter-trails.yml:
 *
 *   npm run import:snowshoe-trails -- --geopackage <schneeschuhwanderwege_2056.gpkg> --names <swissNAMES3D_PKT.csv>
 *   npm run import:winter-trails -- --geopackage <winterwanderwege_2056.gpkg> --names <swissNAMES3D_PKT.csv>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { TRAIL_SOURCES, type TrailSource } from "@/lib/sources/astra-winter-trails/trail";
import { TOUR_SOURCES } from "@/lib/tours/sources";
import { connectionPerStep, createDb } from "@/server/db/client";
import { databaseSize } from "@/server/db/size";
import { loadHutsAbroad } from "@/server/places/huts-abroad";
import { readTrails } from "@/server/sources/astra-winter-trails/geopackage";
import { runTrailsImport } from "@/server/sources/astra-winter-trails/import";
import { readNamedPlaces } from "@/server/sources/swissnames/read";

const { values } = parseArgs({
  options: { source: { type: "string" }, geopackage: { type: "string" }, names: { type: "string" } },
});
const source = (Object.keys(TRAIL_SOURCES) as TrailSource[]).find((key) => key === values.source);
const url = process.env.DATABASE_URL;
if (!source || !values.geopackage || !values.names || !url) {
  throw new Error(
    "Usage: DATABASE_URL=… npm run import:<snowshoe-trails or winter-trails> -- --geopackage <file> --names <file>",
  );
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(source: TrailSource, url: string, files: { geopackage: string; names: string }) {
  const trails = readTrails(source, files.geopackage);
  const places = await readNamedPlaces(files.names, await connectionPerStep(url)(loadHutsAbroad));
  const { db, close } = createDb(url);
  try {
    const result = await runTrailsImport({ db, source, trails, places });
    const summary = [
      `## Import of ${TOUR_SOURCES[source].name}`,
      "",
      `${result.tours} trails; ${result.withStops} have a stop near their ends. ${result.withHutAbroad} pass a hut abroad that only OpenStreetMap has.`,
      await databaseSize(db),
      "",
    ].join("\n");
    process.stdout.write(`${summary}\n`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    }
  } finally {
    await close();
  }
}

void main(source, url, { geopackage: values.geopackage, names: values.names });

/**
 * Import of ASTRA's signposted routes, run monthly and on demand by
 * .github/workflows/import-mountainbikeland.yml, import-veloland.yml and import-wanderland.yml:
 *
 *   npm run import:mountainbikeland -- --geopackage <mountainbikeland_2056.gpkg> --names <swissNAMES3D_PKT.csv>
 *   npm run import:veloland -- --geopackage <veloland_2056.gpkg> --names <swissNAMES3D_PKT.csv>
 *   npm run import:wanderland -- --geopackage <wanderland_2056.gpkg> --names <swissNAMES3D_PKT.csv>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ASTRA_SOURCES, type AstraSource } from "@/lib/sources/astra-routes/stage";
import { TOUR_SOURCES } from "@/lib/tours/sources";
import { connectionPerStep, createDb } from "@/server/db/client";
import { databaseSize } from "@/server/db/size";
import { loadHutsAbroad } from "@/server/places/huts-abroad";
import { readAstraRoutes } from "@/server/sources/astra-routes/geopackage";
import { runAstraImport } from "@/server/sources/astra-routes/import";
import { readNamedPlaces } from "@/server/sources/swissnames/read";

const { values } = parseArgs({
  options: { source: { type: "string" }, geopackage: { type: "string" }, names: { type: "string" } },
});
const source = (Object.keys(ASTRA_SOURCES) as AstraSource[]).find((key) => key === values.source);
const url = process.env.DATABASE_URL;
if (!source || !values.geopackage || !values.names || !url) {
  throw new Error(
    "Usage: DATABASE_URL=… npm run import:<mountainbikeland, veloland or wanderland> -- --geopackage <file> --names <file>",
  );
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(source: AstraSource, url: string, files: { geopackage: string; names: string }) {
  const data = readAstraRoutes(files.geopackage);
  const places = await readNamedPlaces(files.names, await connectionPerStep(url)(loadHutsAbroad));
  const { db, close } = createDb(url);
  try {
    const result = await runAstraImport({ db, source, data, places });
    const summary = [
      `## Import of ${TOUR_SOURCES[source].name}`,
      "",
      `${result.tours} stages and one-stage routes; ${result.withStops} have a stop near their ends. ${result.withHutAbroad} pass a hut abroad that only OpenStreetMap has.`,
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

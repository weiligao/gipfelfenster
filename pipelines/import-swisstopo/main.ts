/**
 * Import of swisstopo's and the SAC's ski and snowshoe routes, run monthly and on demand by
 * .github/workflows/import-swisstopo.yml:
 *
 *   npm run import:swisstopo -- --ski <ski_routes_2056.gpkg> --snowshoe <snowshoe_routes_2056.gpkg> \
 *     --names <swissNAMES3D_PKT.csv>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { connectionPerStep, createDb } from "@/server/db/client";
import { databaseSize } from "@/server/db/size";
import { loadHutsAbroad } from "@/server/places/huts-abroad";
import { readNamedPlaces } from "@/server/sources/swissnames/read";
import { readElevations } from "@/server/sources/swissaltiregio/elevation";
import { readSwisstopoRoutes } from "@/server/sources/swisstopo-routes/geopackage";
import { runSwisstopoImport } from "@/server/sources/swisstopo-routes/import";

const { values } = parseArgs({
  options: {
    ski: { type: "string" },
    snowshoe: { type: "string" },
    names: { type: "string" },
  },
});
const { ski, snowshoe, names } = values;
const url = process.env.DATABASE_URL;
if (!ski || !snowshoe || !names || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run import:swisstopo -- --ski <file> --snowshoe <file> --names <file>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, files: { ski: string; snowshoe: string; names: string }) {
  const routes = [...readSwisstopoRoutes("ski", files.ski), ...readSwisstopoRoutes("snowshoe", files.snowshoe)];
  const places = await readNamedPlaces(files.names, await connectionPerStep(url)(loadHutsAbroad));
  const { db, close } = createDb(url);
  try {
    const result = await runSwisstopoImport({
      db,
      routes,
      elevationsOf: readElevations,
      places,
    });
    const summary = [
      "## Import of swisstopo's and the SAC's ski and snowshoe routes",
      "",
      `${result.tours} routes; ${result.withStops} have a stop near their ends, ${result.withoutStart} have no known start. ${result.withHutAbroad} pass a hut abroad that only OpenStreetMap has.`,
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

void main(url, { ski, snowshoe, names });

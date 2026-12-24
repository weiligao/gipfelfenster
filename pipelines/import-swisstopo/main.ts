/**
 * Import of swisstopo's and the SAC's ski and snowshoe routes, run monthly and on demand by
 * .github/workflows/import-swisstopo.yml:
 *
 *   npm run import:swisstopo -- --ski <ski_routes_2056.gpkg> --snowshoe <snowshoe_routes_2056.gpkg> \
 *     --elevation <dhm25_grid_raster.asc>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createDb } from "@/server/db/client";
import { readElevations } from "@/server/sources/swisstopo-routes/elevation";
import { readSwisstopoRoutes } from "@/server/sources/swisstopo-routes/geopackage";
import { runSwisstopoImport } from "@/server/sources/swisstopo-routes/import";

const { values } = parseArgs({
  options: { ski: { type: "string" }, snowshoe: { type: "string" }, elevation: { type: "string" } },
});
const { ski, snowshoe, elevation } = values;
const url = process.env.DATABASE_URL;
if (!ski || !snowshoe || !elevation || !url) {
  throw new Error(
    "Usage: DATABASE_URL=… npm run import:swisstopo -- --ski <file> --snowshoe <file> --elevation <file>",
  );
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, files: { ski: string; snowshoe: string; elevation: string }) {
  const routes = [...readSwisstopoRoutes("ski", files.ski), ...readSwisstopoRoutes("snowshoe", files.snowshoe)];
  const { db, close } = createDb(url);
  try {
    const result = await runSwisstopoImport({
      db,
      routes,
      elevationsOf: (places) => readElevations(files.elevation, places),
    });
    const summary = [
      "## Import of swisstopo's and the SAC's ski and snowshoe routes",
      "",
      `${result.routes} routes; ${result.tours} have a stop near their ends and are listed.`,
      "",
      "| Left out | Routes |",
      "|---|---|",
      ...Object.entries(result.leftOut).map(([reason, count]) => `| ${reason} | ${count} |`),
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

void main(url, { ski, snowshoe, elevation });

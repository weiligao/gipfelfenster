/**
 * Import of ASTRA's signposted routes, run monthly and on demand by
 * .github/workflows/import-mountainbikeland.yml and import-wanderland.yml:
 *
 *   npm run import:mountainbikeland -- --geopackage <path to mountainbikeland_2056.gpkg>
 *   npm run import:wanderland -- --geopackage <path to wanderland_2056.gpkg>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ASTRA_SOURCES, type AstraSource } from "@/lib/sources/astra-routes/stage";
import { TOUR_SOURCES } from "@/lib/tours/sources";
import { createDb } from "@/server/db/client";
import { readAstraRoutes } from "@/server/sources/astra-routes/geopackage";
import { runAstraImport } from "@/server/sources/astra-routes/import";

const { values } = parseArgs({ options: { source: { type: "string" }, geopackage: { type: "string" } } });
const source = (Object.keys(ASTRA_SOURCES) as AstraSource[]).find((key) => key === values.source);
const url = process.env.DATABASE_URL;
if (!source || !values.geopackage || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run import:<mountainbikeland or wanderland> -- --geopackage <file>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(source: AstraSource, url: string, geopackage: string) {
  const data = readAstraRoutes(geopackage);
  const { db, close } = createDb(url);
  try {
    const result = await runAstraImport({ db, source, data });
    const summary = [
      `## Import of ${TOUR_SOURCES[source].name}`,
      "",
      `${result.stages} stages and one-stage routes; ${result.tours} have a stop near their ends and are listed.`,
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

void main(source, url, values.geopackage);

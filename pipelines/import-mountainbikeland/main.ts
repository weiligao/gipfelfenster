/**
 * Mountainbikeland import, run by .github/workflows/import-mountainbikeland.yml (monthly and on
 * demand):
 *
 *   npm run import:mountainbikeland -- --geopackage <path to mountainbikeland_2056.gpkg>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createDb } from "@/server/db/client";
import { readMountainbikeland } from "@/server/sources/mountainbikeland/geopackage";
import { runMountainbikelandImport } from "@/server/sources/mountainbikeland/import";

const { values } = parseArgs({ options: { geopackage: { type: "string" } } });
const url = process.env.DATABASE_URL;
if (!values.geopackage || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run import:mountainbikeland -- --geopackage <mountainbikeland_2056.gpkg>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, geopackage: string) {
  const data = readMountainbikeland(geopackage);
  const { db, close } = createDb(url);
  try {
    const result = await runMountainbikelandImport({ db, data });
    const summary = [
      "## Mountainbikeland import",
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

void main(url, values.geopackage);

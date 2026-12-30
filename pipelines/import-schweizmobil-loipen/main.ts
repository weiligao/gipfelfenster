/**
 * Import of SchweizMobil's cross-country trails, run monthly and on demand by
 * .github/workflows/import-schweizmobil-loipen.yml:
 *
 *   npm run import:schweizmobil-loipen -- --geopackage <crosscountry.gpkg> --names <swissNAMES3D_PKT.csv>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { connectionPerStep, createDb } from "@/server/db/client";
import { databaseSize } from "@/server/db/size";
import { loadHutsAbroad } from "@/server/places/huts-abroad";
import { readTrails } from "@/server/sources/schweizmobil-loipen/geopackage";
import { runTrailsImport } from "@/server/sources/schweizmobil-loipen/import";
import { readNamedPlaces } from "@/server/sources/swissnames/read";

const { values } = parseArgs({ options: { geopackage: { type: "string" }, names: { type: "string" } } });
const url = process.env.DATABASE_URL;
if (!values.geopackage || !values.names || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run import:schweizmobil-loipen -- --geopackage <file> --names <file>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, files: { geopackage: string; names: string }) {
  const trails = readTrails(files.geopackage);
  const places = await readNamedPlaces(files.names, await connectionPerStep(url)(loadHutsAbroad));
  const { db, close } = createDb(url);
  try {
    const result = await runTrailsImport({ db, trails, places });
    const summary = [
      "## Import of SchweizMobil's cross-country trails",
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

void main(url, { geopackage: values.geopackage, names: values.names });

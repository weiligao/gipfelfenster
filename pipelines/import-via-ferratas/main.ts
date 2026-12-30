/**
 * Import of swisstopo's via ferratas with the grades of OpenStreetMap, run monthly and on demand by
 * .github/workflows/import-via-ferratas.yml:
 *
 *   npm run import:via-ferratas -- --names <swissNAMES3D_PKT.csv> --roads <swissNAMES3D_LIN.csv>
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseRoadNames, VIA_FERRATA_TYPE } from "@/lib/sources/via-ferratas/ferrata";
import { ROADS_LAYER } from "@/lib/sources/via-ferratas/tour";
import { createDb } from "@/server/db/client";
import { databaseSize } from "@/server/db/size";
import { findFeatures } from "@/server/sources/geo-admin/identify";
import { fetchGradedFerratas } from "@/server/sources/openstreetmap/client";
import { readElevations } from "@/server/sources/swissaltiregio/elevation";
import { readNamedPlaces } from "@/server/sources/swissnames/read";
import { runFerratasImport } from "@/server/sources/via-ferratas/import";

const USER_AGENT = "Gipfelfenster import (+https://github.com/weiligao/gipfelfenster)";

const { values } = parseArgs({ options: { names: { type: "string" }, roads: { type: "string" } } });
const url = process.env.DATABASE_URL;
if (!values.names || !values.roads || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run import:via-ferratas -- --names <file> --roads <file>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, files: { names: string; roads: string }) {
  const names = parseRoadNames(readFileSync(files.roads, "utf8"));
  const places = await readNamedPlaces(files.names);
  const pieces = await findFeatures(
    ROADS_LAYER,
    { field: "objektart", value: VIA_FERRATA_TYPE },
    { userAgent: USER_AGENT },
  );
  const osm = await fetchGradedFerratas();
  const { db, close } = createDb(url);
  try {
    const result = await runFerratasImport({ db, pieces, names, osm, elevationsOf: readElevations, places });
    const summary = [
      "## Import of swisstopo's via ferratas",
      "",
      `${result.tours} that Camptocamp doesn't have; ${result.withStops} have a stop near their foot. OpenStreetMap grades ${result.graded} of swisstopo's, and ${result.filled} tours on Camptocamp got a grade from there.`,
      "",
      `- **Imported:** ${result.added.join(", ")}`,
      `- **Left out, without a grade:** ${result.ungraded.join(", ") || "none"}`,
      "",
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

void main(url, { names: values.names, roads: values.roads });

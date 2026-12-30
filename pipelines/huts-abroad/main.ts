/**
 * Huts abroad run, by .github/workflows/huts-abroad.yml (monthly and on demand):
 *
 *   npm run huts-abroad -- --names <swissNAMES3D_PKT.csv>
 *
 * Needs DATABASE_URL (the unpooled Neon address). A hut that is in swisstopo's names is left out. Writes a summary to
 * the job summary when GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { connectionPerStep } from "@/server/db/client";
import { runHutsAbroad } from "@/server/places/huts-abroad";
import { fetchHutsAbroad } from "@/server/sources/openstreetmap/client";
import { readElevations } from "@/server/sources/swissaltiregio/elevation";
import { readNamedPlaces } from "@/server/sources/swissnames/read";

const { names } = parseArgs({ options: { names: { type: "string" } } }).values;
const url = process.env.DATABASE_URL;
if (!names || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run huts-abroad -- --names <file>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, names: string) {
  const places = await readNamedPlaces(names);
  const { version, huts, unnamed, official, ...changes } = await runHutsAbroad({
    withDb: connectionPerStep(url),
    fetchHuts: () => fetchHutsAbroad(places),
    elevationsOf: readElevations,
  });
  const summary = [
    `## Huts abroad (version ${version})`,
    "",
    `${huts} huts; left out: ${official} in swissNAMES3D, ${unnamed} without a name.`,
    "",
    ...Object.entries(changes).map(
      ([change, names]) => `- ${change}: ${names.length}${names.length > 0 ? ` (${names.join(", ")})` : ""}`,
    ),
    "",
  ].join("\n");
  process.stdout.write(`${summary}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url, names);

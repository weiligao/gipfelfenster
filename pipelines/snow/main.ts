/**
 * Snow run, by .github/workflows/avalanche.yml (twice a day and on demand):
 *
 *   npm run snow
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { connectionPerStep } from "@/server/db/client";
import { createMeteoSwissStationClient } from "@/server/sources/meteoswiss/stations";
import { createSlfMeasurementClient } from "@/server/sources/slf/measurements";
import { runSnow } from "@/server/snow/run";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run snow");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runSnow({
    withDb: connectionPerStep(url),
    slf: createSlfMeasurementClient(),
    meteoswiss: createMeteoSwissStationClient(),
    log,
  });
  const summary = [
    `## Measured snow (version ${result.version})`,
    "",
    `${result.measuring} stations with a current snow depth; ${result.used} of them stand for ${result.matched} of ${result.nodes} weather points.`,
    `${result.linesMatched} of ${result.lines} ski and snowshoe tours with a line have further stations along it.`,
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

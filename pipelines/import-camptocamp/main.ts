/**
 * Camptocamp import, run by .github/workflows/import-camptocamp.yml (weekly and on demand):
 *
 *   npm run import:camptocamp -- --stops <path to stops.txt> --localities <path to the locality CSV> [--full]
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes the coverage report to the job
 * summary when GITHUB_STEP_SUMMARY is set. Exits with 1 when routes couldn't be fetched,
 * after saving everything else, so the failure shows in GitHub.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { coverageMarkdown } from "@/lib/sources/camptocamp/day-tours";
import { createCamptocampClient } from "@/server/sources/camptocamp/client";
import { runCamptocampImport } from "@/server/sources/camptocamp/import";
import { createDb } from "@/server/db/client";
import { createForecastPageCheck } from "@/server/sources/meteoswiss/forecast-page";

const { values } = parseArgs({
  options: { stops: { type: "string" }, localities: { type: "string" }, full: { type: "boolean", default: false } },
});
const url = process.env.DATABASE_URL;
if (!values.stops || !values.localities || !url) {
  throw new Error(
    "Usage: DATABASE_URL=… npm run import:camptocamp -- --stops <stops.txt> --localities <localities.csv> [--full]",
  );
}

const log = (line: string) => process.stdout.write(`${line}\n`);

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, stops: string, localities: string) {
  const { db, close } = createDb(url);
  try {
    const result = await runCamptocampImport({
      db,
      client: createCamptocampClient(),
      stopsCsv: readFileSync(stops, "utf8"),
      localitiesCsv: readFileSync(localities, "utf8"),
      checkForecastPage: createForecastPageCheck(),
      full: values.full,
      log,
    });
    const summary = [
      `## Camptocamp import${result.full ? " (full)" : ""}`,
      "",
      `${result.stops} stops; ${result.listed} routes listed, ${result.fetched} fetched, ${result.withdrawn} withdrawn, ${result.failed.length} failed.`,
      "",
      coverageMarkdown(result.coverage),
      `${result.localities.accessPoints} access points with a locality; ${result.localities.checked} MeteoSwiss pages checked, ${result.localities.found} found.`,
      "",
      ...(result.failed.length > 0 ? [`Failed (tried again next run): ${result.failed.join(", ")}`, ""] : []),
    ].join("\n");
    log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    }
    process.exitCode = result.failed.length > 0 ? 1 : 0;
  } finally {
    await close();
  }
}

void main(url, values.stops, values.localities);

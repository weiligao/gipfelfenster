/**
 * Camptocamp import, run by .github/workflows/import-camptocamp.yml (weekly and on demand):
 *
 *   npm run import:camptocamp -- --stops <path to stops.txt> --official-stops <Betriebspunkt.csv> --localities <path to the locality CSV> \
 *     --forecast-points <path to MeteoSwiss's point list> --names <swissNAMES3D_PKT.csv> [--full] [--allow-withdraw]
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes the coverage report to the job
 * summary when GITHUB_STEP_SUMMARY is set. Exits with 1 when routes or crags couldn't be fetched,
 * after saving everything else, so the failure shows in GitHub.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { coverageMarkdown } from "@/lib/sources/camptocamp/day-tours";
import { createCamptocampClient } from "@/server/sources/camptocamp/client";
import { runCamptocampImport } from "@/server/sources/camptocamp/import";
import { connectionPerStep, createDb } from "@/server/db/client";
import { databaseSize } from "@/server/db/size";
import { loadHutsAbroad } from "@/server/places/huts-abroad";
import { readNamedPlaces } from "@/server/sources/swissnames/read";
import { createForecastPageCheck } from "@/server/sources/meteoswiss/forecast-page";

const { values } = parseArgs({
  options: {
    stops: { type: "string" },
    "official-stops": { type: "string" },
    localities: { type: "string" },
    "forecast-points": { type: "string" },
    names: { type: "string" },
    full: { type: "boolean", default: false },
    "allow-withdraw": { type: "boolean", default: false },
  },
});
const url = process.env.DATABASE_URL;
if (
  !values.stops ||
  !values["official-stops"] ||
  !values.localities ||
  !values["forecast-points"] ||
  !values.names ||
  !url
) {
  throw new Error(
    "Usage: DATABASE_URL=… npm run import:camptocamp -- --stops <stops.txt> --official-stops <Betriebspunkt.csv> --localities <localities.csv> --forecast-points <meta_point.csv> --names <file> [--full] [--allow-withdraw]",
  );
}

const log = (line: string) => process.stdout.write(`${line}\n`);

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(
  url: string,
  stops: string,
  officialStops: string,
  localities: string,
  forecastPoints: string,
  names: string,
) {
  const places = await readNamedPlaces(names, await connectionPerStep(url)(loadHutsAbroad));
  const { db, close } = createDb(url);
  try {
    const result = await runCamptocampImport({
      db,
      client: createCamptocampClient(),
      stopsCsv: readFileSync(stops, "utf8"),
      officialStopsCsv: readFileSync(officialStops, "utf8"),
      localitiesCsv: readFileSync(localities, "utf8"),
      // MeteoSwiss writes the list in Latin-1.
      forecastPointsCsv: readFileSync(forecastPoints, "latin1"),
      checkForecastPage: createForecastPageCheck(),
      places,
      full: values.full,
      allowWithdraw: values["allow-withdraw"],
      log,
    });
    const summary = [
      `## Camptocamp import${result.full ? " (full)" : ""}`,
      "",
      `${result.stops} stops, ${result.untimedStops} more without a timetable; ${result.listed} routes listed, ${result.fetched} fetched, ${result.withdrawn} withdrawn; ${result.cragsFetched} crags fetched; ${result.failed.length} failed.`,
      "",
      coverageMarkdown(result.coverage),
      `${result.withHutAbroad} tours pass a hut abroad that only OpenStreetMap has.`,
      `${result.forecastPages.waypoints} waypoints, ${result.forecastPages.ownPages} with their own MeteoSwiss page; ${result.forecastPages.checked} pages checked, ${result.forecastPages.found} found.`,
      await databaseSize(db),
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

void main(url, values.stops, values["official-stops"], values.localities, values["forecast-points"], values.names);

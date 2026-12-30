/**
 * Weather run, by .github/workflows/weather.yml (four times a day and on demand):
 *
 *   npm run weather
 *
 * Needs DATABASE_URL (the unpooled Neon address) and Python with
 * pipelines/weather/extract/requirements.txt installed (`PYTHON`, default `python3`). Writes a
 * summary to the job summary when GITHUB_STEP_SUMMARY is set.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { iconForecast } from "@/lib/sources/meteoswiss/icon";
import { iconMaps } from "@/lib/sources/meteoswiss/icon-maps";
import { MAP_GRID } from "@/lib/weather/maps";
import type { ForecastPoint } from "@/lib/weather/points";
import { connectionPerStep } from "@/server/db/client";
import { databaseSize } from "@/server/db/size";
import { runWeather } from "@/server/weather/run";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run weather");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

/** Today in Switzerland, YYYY-MM-DD. */
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());

/** MeteoSwiss's forecast at the points and for the maps, read from its model files by the Python extractor. */
function forecast(points: readonly ForecastPoint[]) {
  const dir = mkdtempSync(join(tmpdir(), "weather-"));
  const inputPath = join(dir, "input.json");
  const outPath = join(dir, "forecast.ndjson");
  const mapsPath = join(dir, "maps.bin");
  writeFileSync(inputPath, JSON.stringify({ places: points, map: MAP_GRID }));
  execFileSync(
    process.env.PYTHON ?? "python3",
    ["pipelines/weather/extract/extract.py", inputPath, outPath, mapsPath],
    {
      stdio: "inherit",
    },
  );
  return Promise.resolve({
    points: iconForecast(readFileSync(outPath, "utf8"), points),
    maps: iconMaps(readFileSync(mapsPath)),
  });
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  // A fresh connection for each database step, closed while the run reads the forecast.
  const withDb = connectionPerStep(url);
  const result = await runWeather({
    withDb,
    forecast,
    today,
    log,
  });
  const summary = [
    `## Weather (version ${result.version})`,
    "",
    `${result.nodes} weather points as ${result.places} places, from MeteoSwiss's ICON-CH1/CH2 files.`,
    `Forecast from ${result.firstDate} to ${result.lastDate}.`,
    `${result.maps.count} maps, ${Math.round(result.maps.bytes / 1000)} KB.`,
    await withDb(databaseSize),
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

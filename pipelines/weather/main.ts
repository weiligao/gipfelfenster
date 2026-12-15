/**
 * Weather run, by .github/workflows/weather.yml (twice a day and on demand):
 *
 *   npm run weather
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { Agent, setGlobalDispatcher } from "undici";
import { connectionPerStep } from "@/server/db/client";
import { createOpenMeteoClient } from "@/server/sources/open-meteo/client";
import { runWeather } from "@/server/weather/run";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run weather");
}

/**
 * Keep the connection to Open-Meteo open between requests. Node's fetch closes an idle
 * connection after 4 s when the server doesn't say how long it keeps it, and Open-Meteo doesn't;
 * with 6 s between requests, each one needed a new connection, and from GitHub's runners new
 * connections to Open-Meteo often time out. The server keeps an open one for longer.
 */
setGlobalDispatcher(new Agent({ keepAliveTimeout: 60_000, keepAliveMaxTimeout: 60_000 }));

const log = (line: string) => process.stdout.write(`${line}\n`);

/** Today in Switzerland, YYYY-MM-DD. */
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());

/**
 * Places a run may ask for: two scheduled runs stay under Open-Meteo's 10,000 points a day,
 * with room for a run by hand, and one run under its 5,000 an hour.
 */
const MAX_PLACES = 4500;

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runWeather({
    // A fresh connection for each database step, closed while the run fetches.
    withDb: connectionPerStep(url),
    client: createOpenMeteoClient({ log }),
    today,
    maxPlaces: MAX_PLACES,
    log,
  });
  const summary = [
    `## Weather (version ${result.version})`,
    "",
    `${result.nodes} weather points as ${result.places} places, in ${result.requests} requests to Open-Meteo.`,
    `Forecast from ${result.firstDate} to ${result.lastDate}.`,
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

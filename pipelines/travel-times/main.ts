/**
 * Travel times, run by .github/workflows/travel-times.yml (nightly and on demand):
 *
 *   npm run travel-times -- --feed <folder of the unzipped GTFS feed> [--days 14]
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary
 * when GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ORIGINS } from "@/lib/travel/origins";
import { createDb } from "@/server/db/client";
import { runTravelTimes, type WithDb } from "@/server/travel/run";

const { values } = parseArgs({ options: { feed: { type: "string" }, days: { type: "string", default: "14" } } });
const url = process.env.DATABASE_URL;
if (!values.feed || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run travel-times -- --feed <folder> [--days 14]");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

/** Today in Switzerland, YYYY-MM-DD: the dates the timetable uses. */
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, feedDir: string) {
  // A fresh connection for each database step, closed while the job computes.
  const withDb: WithDb = async (step) => {
    const { db, close } = createDb(url);
    try {
      return await step(db);
    } finally {
      await close();
    }
  };
  const result = await runTravelTimes({
    withDb,
    feedDir,
    origins: ORIGINS,
    firstDate: today,
    days: Number(values.days),
    log,
  });
  const summary = [
    `## Travel times (version ${result.version})`,
    "",
    `${result.trailheads} trailhead stops, from ${today} for ${values.days} days.`,
    "",
    ...result.reached.map(
      (r) => `- From ${r.origin}: ${r.out} stops reachable on the way there, ${r.back} on the way back (first day).`,
    ),
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url, values.feed);

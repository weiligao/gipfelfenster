/**
 * Travel times, run by .github/workflows/travel-times.yml (nightly and on demand):
 *
 *   npm run travel-times -- --feed <folder of the unzipped GTFS feed> [--days 5] [--full]
 *
 * Days whose inputs haven't changed since the live version are reused; --full computes them all.
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary
 * when GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { HUBS } from "@/lib/travel/hubs";
import { connectionPerStep } from "@/server/db/client";
import { runTravelTimes } from "@/server/travel/run";

const { values } = parseArgs({
  options: {
    feed: { type: "string" },
    // As far as the forecast (pipelines/weather).
    days: { type: "string", default: "5" },
    full: { type: "boolean", default: false },
  },
});
const url = process.env.DATABASE_URL;
if (!values.feed || !url) {
  throw new Error("Usage: DATABASE_URL=… npm run travel-times -- --feed <folder> [--days 5] [--full]");
}

const log = (line: string) => process.stdout.write(`${line}\n`);
const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

/** Today in Switzerland, YYYY-MM-DD: the dates the timetable uses. */
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, feedDir: string) {
  const result = await runTravelTimes({
    // A fresh connection for each database step, closed while the job computes.
    withDb: connectionPerStep(url),
    feedDir,
    origins: HUBS,
    firstDate: today,
    days: Number(values.days),
    full: values.full,
    log,
  });
  const summary = [
    `## Travel times (version ${result.version})`,
    "",
    `${result.trailheads} trailhead stops and ${result.onTheWay} on the way, from ${today} for ${values.days} days.`,
    `${result.computed} origin days computed, ${result.reused} reused (inputs unchanged).`,
    `Computed rows: ${mb(result.bytes.trailheads)} MB to and from them, ${mb(result.bytes.legs)} MB of legs between stops and hubs, ${mb(result.bytes.bike)} MB with a bike.`,
    ...(result.hasBikeMarks
      ? []
      : [
          "",
          "**The feed marks no trip as without bikes any more** (`hints` in trips.txt): tours by bike have no travel times.",
        ]),
    "",
    ...result.reached.map((r) =>
      r.out === null
        ? `- From ${r.origin}: first day reused.`
        : `- From ${r.origin}: ${r.out} stops reachable on the way there, ${r.back} on the way back (first day).`,
    ),
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url, values.feed);

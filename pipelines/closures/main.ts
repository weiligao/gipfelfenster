/**
 * Closures run, by .github/workflows/closures.yml (daily and on demand):
 *
 *   npm run closures
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { runClosures } from "@/server/closures/run";
import { connectionPerStep } from "@/server/db/client";
import { createClosureClient } from "@/server/sources/astra-closures/client";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run closures");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runClosures({ withDb: connectionPerStep(url), client: createClosureClient(), log });
  const summary = [
    `## Trail closures (version ${result.version})`,
    "",
    `${result.closures} closed stretches, ${result.used} of them on a tour.`,
    `${result.matched} of ${result.tours} tours have one; ${result.withoutLine} have no line and were checked at their waypoints.`,
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

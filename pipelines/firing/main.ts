/**
 * Firing notices run, by .github/workflows/closures.yml (daily and on demand):
 *
 *   npm run firing
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { connectionPerStep } from "@/server/db/client";
import { runFiring } from "@/server/firing/run";
import { fetchFiringZones } from "@/server/sources/vbs-firing/client";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run firing");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runFiring({ withDb: connectionPerStep(url), fetchZones: fetchFiringZones });
  const summary = [
    `## Firing notices (version ${result.version}), until ${result.until}`,
    "",
    `${result.zones} danger zones, ${result.active} with firing on some day, ${result.used} on a tour.`,
    `${result.matched} of ${result.tours} tours lead through a zone, ${result.affected} through one with firing on some day.`,
    "",
  ].join("\n");
  process.stdout.write(`${summary}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

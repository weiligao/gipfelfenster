/**
 * Reports run, by .github/workflows/reports.yml (twice a day and on demand):
 *
 *   npm run reports
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { connectionPerStep } from "@/server/db/client";
import { runReports } from "@/server/reports/run";
import { createCamptocampClient } from "@/server/sources/camptocamp/client";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run reports");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runReports({
    withDb: connectionPerStep(url),
    camptocamp: createCamptocampClient(),
    log,
  });
  const summary = [
    `## Reports (version ${result.version})`,
    "",
    `${result.listed} outings listed, ${result.fetched} of them fetched in this run; ${result.tours} tours with a report.`,
    `${result.asked} routes asked for their last reports, ${result.toAsk} still to ask.`,
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

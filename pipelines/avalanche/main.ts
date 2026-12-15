/**
 * Avalanche run, by .github/workflows/avalanche.yml (after each of SLF's issues and on demand):
 *
 *   npm run avalanche
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { swissDate } from "@/lib/tour-search";
import { runAvalanche } from "@/server/avalanche/run";
import { connectionPerStep } from "@/server/db/client";
import { createSlfClient } from "@/server/sources/slf/client";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run avalanche");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runAvalanche({
    withDb: connectionPerStep(url),
    client: createSlfClient(),
    today: swissDate(new Date()),
    log,
  });
  const summary = [
    `## Avalanche bulletin (version ${result.version})`,
    "",
    ...result.days.map(
      ({ day, publishedAt, regions }) => `- ${day}: published ${publishedAt}, ${regions} regions rated`,
    ),
    "",
    `${result.nodes} weather points, ${result.outside} outside every warning region.`,
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

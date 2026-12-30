/**
 * The walks between the tours' starts and ends and the stops around them, by .github/workflows/travel-times.yml before
 * the travel times:
 *
 *   npm run walks
 *
 * Downloads swisstopo's paths (517 MB) only if a place or stop changed. Needs DATABASE_URL (the unpooled Neon address).
 * Writes a summary to the job summary when GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { connectionPerStep } from "@/server/db/client";
import { EDITION, readWays } from "@/server/sources/swisstlm3d/client";
import { runWalks } from "@/server/walks/run";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run walks");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runWalks({ withDb: connectionPerStep(url), readWays, edition: EDITION });
  const summary = [
    "## Walks to the stops",
    "",
    result
      ? `${result.walks} walks for ${result.reached} of ${result.places} starts and ends with stops around them.`
      : "Unchanged.",
    "",
    "",
  ].join("\n");
  process.stdout.write(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

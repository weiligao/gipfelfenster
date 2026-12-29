/**
 * Wildlife zones run, by .github/workflows/wildlife.yml (weekly and on demand):
 *
 *   npm run wildlife
 *
 * Needs DATABASE_URL (the unpooled Neon address). Writes a summary to the job summary when
 * GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { connectionPerStep } from "@/server/db/client";
import { fetchWildlifeZones } from "@/server/sources/bafu-zones/client";
import { runWildlife } from "@/server/wildlife/run";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Usage: DATABASE_URL=… npm run wildlife");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const result = await runWildlife({ withDb: connectionPerStep(url), fetchZones: fetchWildlifeZones });
  const summary = [
    `## Wildlife zones (version ${result.version})`,
    "",
    `${result.restZones} rest zones and ${result.reserves} game reserves, ${result.used} of them on a tour; ${result.leftOut} rest zones left out for their canton's terms.`,
    `The season of ${result.inWords} zones is only described, so they always count.`,
    "",
    ...result.tours.map(({ activity, total, matched }) => `- ${activity}: ${matched} of ${total} tours`),
    "",
  ].join("\n");
  process.stdout.write(`${summary}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url);

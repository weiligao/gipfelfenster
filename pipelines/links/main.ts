/**
 * Links run, by .github/workflows/links.yml (weekly and on demand):
 *
 *   npm run links -- --sac huts.gpkg
 *
 * Needs DATABASE_URL (the unpooled Neon address) and swisstopo's file of winter accommodation. Writes a summary to
 * the job summary when GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { connectionPerStep } from "@/server/db/client";
import { runLinks } from "@/server/places/run";
import { createCamptocampClient } from "@/server/sources/camptocamp/client";
import { fetchOsmHuts } from "@/server/sources/openstreetmap/client";
import { readSacHuts } from "@/server/sources/swisstopo-huts/geopackage";

const url = process.env.DATABASE_URL;
const { sac } = parseArgs({ options: { sac: { type: "string" } } }).values;
if (!url || !sac) {
  throw new Error("Usage: DATABASE_URL=… npm run links -- --sac huts.gpkg");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, sac: string) {
  const { version, huts, linked, problems } = await runLinks({
    withDb: connectionPerStep(url),
    osmHuts: fetchOsmHuts,
    camptocamp: createCamptocampClient(),
    sacHuts: () => readSacHuts(sac),
    log,
  });
  const summary = [
    `## Links to huts (version ${version})`,
    "",
    `Of ${huts} places: ${linked.openstreetmap} with a link from OpenStreetMap, ${linked.camptocamp} from Camptocamp, ${linked.sac} to the SAC.`,
    "",
    "Unclear links are shown, moved ones aren't, gone ones only until the next run.",
    "",
    "| Link | Source | Check | Answer |",
    "| --- | --- | --- | --- |",
    ...problems.map(({ url, source, state, answer }) => `| ${url} | ${source} | ${state} | ${answer} |`),
    "",
  ].join("\n");
  log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

void main(url, sac);

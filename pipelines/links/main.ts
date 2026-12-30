/**
 * Links run, by .github/workflows/links.yml (weekly and on demand):
 *
 *   npm run links -- --sac huts.gpkg --stops Betriebspunkt.csv --feed feed/
 *
 * Needs DATABASE_URL (the unpooled Neon address) and swisstopo's file of winter accommodation, the official
 * list of stops and the unzipped GTFS feed. Writes a summary to the job summary when GITHUB_STEP_SUMMARY is set.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseLiftStops } from "@/lib/sources/bav/stops";
import { connectionPerStep } from "@/server/db/client";
import { runLinks, type Linked } from "@/server/places/run";
import { createCamptocampClient } from "@/server/sources/camptocamp/client";
import { readLiftOperators } from "@/server/sources/gtfs/lift-operators";
import { fetchOsmHuts, fetchOsmLifts } from "@/server/sources/openstreetmap/client";
import { readSacHuts } from "@/server/sources/swisstopo-huts/geopackage";

const url = process.env.DATABASE_URL;
const { sac, stops, feed } = parseArgs({
  options: { sac: { type: "string" }, stops: { type: "string" }, feed: { type: "string" } },
}).values;
if (!url || !sac || !stops || !feed) {
  throw new Error("Usage: DATABASE_URL=… npm run links -- --sac huts.gpkg --stops Betriebspunkt.csv --feed feed/");
}

const log = (line: string) => process.stdout.write(`${line}\n`);

/** «1346 huts, with a link from openstreetmap: 747, camptocamp: 25, sac: 9.» */
const line = ({ kind, places, linked }: Linked) =>
  `- ${places} ${kind}, with a link from ${Object.entries(linked)
    .map(([source, count]) => `${source}: ${count}`)
    .join(", ")}.`;

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string, sac: string, stops: string, feed: string) {
  const { version, huts, lifts, centers, problems } = await runLinks({
    withDb: connectionPerStep(url),
    osmHuts: fetchOsmHuts,
    camptocamp: createCamptocampClient(),
    sacHuts: () => readSacHuts(sac),
    lifts: async () => ({
      stops: parseLiftStops(readFileSync(stops, "utf8")),
      openStreetMap: await fetchOsmLifts(),
      timetable: await readLiftOperators(feed),
    }),
    log,
  });
  const summary = [
    `## Links to huts, lifts and cross-country centers (version ${version})`,
    "",
    line(huts),
    line(lifts),
    line(centers),
    "",
    "Unclear links are shown, moved ones only for lifts, gone ones only until the next run.",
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

void main(url, sac, stops, feed);

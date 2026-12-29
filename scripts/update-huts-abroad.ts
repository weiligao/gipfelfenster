/**
 * Refreshes the huts beyond the border (`src/lib/sources/openstreetmap/huts-abroad.json`) from OpenStreetMap, with their
 * elevations from swisstopo's model, by hand:
 *
 *   npm run update-huts-abroad -- --names <swissNAMES3D_PKT.csv>
 *
 * The names are the file the imports download (.github/workflows/import-swisstopo.yml): a hut in it is left out. Look
 * at the diff before committing it: anyone can edit OpenStreetMap.
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { format } from "prettier";
import { lonLatToLv95 } from "@/lib/geo";
import { fetchHutsAbroad } from "@/server/sources/openstreetmap/client";
import { readElevations } from "@/server/sources/swissaltiregio/elevation";
import { readNamedPlaces } from "@/server/sources/swissnames/read";

const FILE = "src/lib/sources/openstreetmap/huts-abroad.json";

const { values } = parseArgs({ options: { names: { type: "string" } } });
if (!values.names) {
  throw new Error("Usage: npm run update-huts-abroad -- --names <file>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(names: string) {
  const { huts, unnamed, official } = await fetchHutsAbroad(await readNamedPlaces(names));
  const elevations = await readElevations(huts.map(lonLatToLv95));
  const complete = huts.map((hut, i) => {
    const elevationM = elevations[i];
    if (typeof elevationM !== "number") {
      throw new Error(`${hut.name} is outside swisstopo's elevation model`);
    }
    return { ...hut, elevationM: Math.round(elevationM) };
  });
  writeFileSync(FILE, await format(JSON.stringify(complete), { parser: "json", printWidth: 120 }));
  process.stdout.write(
    `${huts.length} huts written; left out: ${official} in swissNAMES3D, ${unnamed} without a name.\n`,
  );
}

void main(values.names);

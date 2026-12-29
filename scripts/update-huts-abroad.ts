/**
 * Refreshes the huts beyond the border (`src/lib/sources/openstreetmap/huts-abroad.json`) from OpenStreetMap, by hand:
 *
 *   npm run update-huts-abroad -- --names <swissNAMES3D_PKT.csv>
 *
 * The names are the file the imports download (.github/workflows/import-swisstopo.yml): a hut in it is left out. Look
 * at the diff before committing it: anyone can edit OpenStreetMap.
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { format } from "prettier";
import { fetchHutsAbroad } from "@/server/sources/openstreetmap/client";
import { readNamedPlaces } from "@/server/sources/swissnames/read";

const FILE = "src/lib/sources/openstreetmap/huts-abroad.json";

const { values } = parseArgs({ options: { names: { type: "string" } } });
if (!values.names) {
  throw new Error("Usage: npm run update-huts-abroad -- --names <file>");
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(names: string) {
  const { huts, unnamed, withoutElevation, official } = await fetchHutsAbroad(await readNamedPlaces(names));
  writeFileSync(FILE, await format(JSON.stringify(huts), { parser: "json", printWidth: 120 }));
  process.stdout.write(
    `${huts.length} huts written; left out: ${official} in swissNAMES3D, ${unnamed} without a name, ${withoutElevation} without an elevation.\n`,
  );
}

void main(values.names);

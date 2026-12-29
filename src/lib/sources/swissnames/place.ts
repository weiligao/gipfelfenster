import { lv95ToLonLat } from "../../geo";
import type { NamedPlace } from "../../tours/named-places";

/**
 * swisstopo's swissNAMES3D, the names of the national map: its table of points, a CSV file with
 * semicolons and no quotes. Read here are the summits, passes, huts, stops, lift
 * stations and local names.
 */

const COLUMNS = ["UUID", "NAME", "STATUS", "OBJEKTART", "GEBAEUDENUTZUNG", "E", "N", "Z"] as const;
type Column = (typeof COLUMNS)[number];

const KINDS: Partial<Record<string, NamedPlace["kind"]>> = {
  "Alpiner Gipfel": "summit",
  Hauptgipfel: "summit",
  Gipfel: "summit",
  Haupthuegel: "summit",
  Huegel: "summit",
  Felskopf: "summit",
  Pass: "pass",
  Strassenpass: "pass",
  "Haltestelle Bahn": "stop",
  "Haltestelle Bus": "stop",
  "Haltestelle Schiff": "stop",
  // Cable cars, chairlifts and funiculars.
  "Uebrige Bahnen": "lift",
  "Flurname swisstopo": "place",
  "Lokalname swisstopo": "place",
};

/** What mountain huts are used as: a shelter, or like other inns away from settlements. The data doesn't tell those apart. */
const HUT_USES = ["Schutzhuette", "Gasthof abgelegen"];
/** The use of three bivouacs isn't known in the data (`k_W`), so their name tells: Fusshornbiwak, Lonza Biwak, Rosenlauibiwak. */
const UNKNOWN_USE = "k_W";
const BIVOUAC = /biwak/iu;
/** Below, they are restaurants. */
export const MIN_HUT_M = 1000;

/** The status of a name in the local language; others are "ueblich" or "informell", such as «Passo del Sempione» for the Simplonpass. */
const OFFICIAL = "offiziell";

/** A line of the table: a place with one of its names. */
export type NameLine = Omit<NamedPlace, "otherNames"> & { isOfficial: boolean };

/** Reads the header line; returns what reads a line below it, null for a place of another kind. Throws without a column. */
export function placeReader(header: string): (line: string) => NameLine | null {
  const names = header.replace(/^\uFEFF/, "").split(";");
  const at = Object.fromEntries(COLUMNS.map((column) => [column, names.indexOf(column)])) as Record<Column, number>;
  const missing = COLUMNS.filter((column) => at[column] < 0);
  if (missing.length > 0) {
    throw new Error(`The names have no column ${missing.join(", ")}`);
  }
  return (line) => {
    const values = line.split(";");
    const value = (column: Column) => values[at[column]] ?? "";
    const [east, north, elevationM] = [Number(value("E")), Number(value("N")), Number(value("Z"))];
    const use = value("GEBAEUDENUTZUNG");
    const isBivouac = value("OBJEKTART") === "Gebaeude" && use === UNKNOWN_USE && BIVOUAC.test(value("NAME"));
    const isHut = (HUT_USES.includes(use) || isBivouac) && elevationM >= MIN_HUT_M;
    const kind = isHut ? "hut" : KINDS[value("OBJEKTART")];
    return kind
      ? {
          id: value("UUID"),
          kind,
          name: value("NAME"),
          isOfficial: value("STATUS") === OFFICIAL,
          position: lv95ToLonLat([east, north]),
          elevationM,
        }
      : null;
  };
}

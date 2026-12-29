import { splitCsvLine } from "../../csv";
import { lv95ToLonLat, type LonLat } from "../../geo";
import type { LiftStop } from "../../places/lifts";
import type { Stop } from "../gtfs/stops";

/**
 * Reads the official list of public transport stops of the Federal Office of Transport (`Betriebspunkt.csv` of
 * `ch.bav.haltestellen-oev`, in German). It also has stops the timetable feed lacks, mostly chairlifts and seasonal
 * buses. Its stop numbers are the feed's.
 */
const COLUMNS = [
  "Name",
  "Nummer",
  "Transportunternehmen_Nummer",
  "Betriebspunkttyp_Bezeichnung",
  "Verkehrsmittel_Bezeichnung",
  "E",
  "N",
  "H",
] as const;
type Column = (typeof COLUMNS)[number];

export interface OfficialStop extends Stop {
  /** Null where the list has none. */
  elevationM: number | null;
}

type Value = (column: Column) => string;

/** What `read` makes of each stop that passengers use. */
function readStops<Read>(text: string, read: (value: Value, position: LonLat) => Read[]): Read[] {
  const [header = "", ...lines] = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const names = splitCsvLine(header);
  const missing = COLUMNS.filter((column) => !names.includes(column));
  if (missing.length > 0) {
    throw new Error(`The official stops have no column ${missing.join(", ")}`);
  }
  return lines.filter(Boolean).flatMap((line) => {
    const fields = splitCsvLine(line);
    const value = (column: Column) => fields[names.indexOf(column)] ?? "";
    // Not junctions and depots ("Bedienpunkt", "Dienststation"), nor what no vehicle serves.
    const isStop =
      value("Betriebspunkttyp_Bezeichnung").startsWith("Haltestelle") && value("Verkehrsmittel_Bezeichnung");
    return isStop ? read(value, lv95ToLonLat([Number(value("E")), Number(value("N"))])) : [];
  });
}

export const parseOfficialStops = (text: string): OfficialStop[] =>
  readStops(text, (value, position) => [
    {
      id: value("Nummer"),
      name: value("Name"),
      elevationM: Math.round(Number(value("H"))) || null,
      ...position,
    },
  ]);

const LIFTS = /Sesselbahn|Kabinenbahn|Standseilbahn|Aufzug/;

/** The stops of chairlifts, cable cars, funiculars and elevators, with the company that runs them. */
export const parseLiftStops = (text: string): LiftStop[] =>
  readStops(text, (value, position) =>
    LIFTS.test(value("Verkehrsmittel_Bezeichnung"))
      ? [{ id: value("Nummer"), company: value("Transportunternehmen_Nummer"), position }]
      : [],
  );

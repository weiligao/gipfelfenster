import { splitCsvLine } from "../../csv";
import { lv95ToLonLat } from "../../geo";
import type { Stop } from "../gtfs/stops";

/**
 * Reads the official list of public transport stops of the Federal Office of Transport (`Betriebspunkt.csv` of
 * `ch.bav.haltestellen-oev`, in German). It also has stops the timetable feed lacks, mostly chairlifts and seasonal
 * buses. Its stop numbers are the feed's.
 */
const COLUMNS = ["Name", "Nummer", "Betriebspunkttyp_Bezeichnung", "Verkehrsmittel_Bezeichnung", "E", "N"] as const;
type Column = (typeof COLUMNS)[number];

export function parseOfficialStops(text: string): Stop[] {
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
    return isStop
      ? [{ id: value("Nummer"), name: value("Name"), ...lv95ToLonLat([Number(value("E")), Number(value("N"))]) }]
      : [];
  });
}

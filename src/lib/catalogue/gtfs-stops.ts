/**
 * Reads the stations from the Swiss GTFS feed's `stops.txt` (opentransportdata.swiss).
 * Platforms and other child stops are skipped: a tour needs the station, not its platform.
 * A stop is identified by its Swiss stop number (`didok`, the UIC number), which stays the
 * same between feeds and is what `HOME_STATIONS` uses.
 */

export interface Stop {
  /** Swiss stop number (`didok`), e.g. "8505000". */
  id: string;
  name: string;
  lon: number;
  lat: number;
}

/** Splits one CSV line; fields may be quoted, with `""` for a quote inside. */
function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      fields.push(field);
      field = "";
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

export function parseStops(text: string): Stop[] {
  const [header, ...lines] = text.replace(/^﻿/, "").split(/\r?\n/);
  const columns = splitCsvLine(header ?? "");
  const column = (name: string): number => {
    const index = columns.indexOf(name);
    if (index < 0) {
      throw new Error(`stops.txt has no ${name} column`);
    }
    return index;
  };
  const id = column("didok");
  const name = column("stop_name");
  const lat = column("stop_lat");
  const lon = column("stop_lon");
  const locationType = column("location_type");
  const parent = column("parent_station");

  const stops = new Map<string, Stop>();
  for (const line of lines) {
    if (!line.trim()) {
      continue;
    }
    const fields = splitCsvLine(line);
    const isStation = fields[locationType] === "1" || !fields[parent];
    const stopId = fields[id];
    const position = { lat: Number(fields[lat]), lon: Number(fields[lon]) };
    if (
      !isStation ||
      !stopId ||
      stops.has(stopId) ||
      !Number.isFinite(position.lat) ||
      !Number.isFinite(position.lon)
    ) {
      continue;
    }
    stops.set(stopId, { id: stopId, name: fields[name] ?? "", ...position });
  }
  return [...stops.values()];
}

/**
 * MeteoSwiss's measuring stations (open data, CC BY 4.0): the automatic stations (SwissMetNet,
 * `ogd-smn`) and the manual precipitation and snow stations (`ogd-nime`). Their station lists,
 * which of them still measure snow depth, and the latest snow depth in a station's data file.
 * The files are semicolon-separated, in Latin-1, with times in UTC ("16.12.2026 07:30").
 */
import type { Locale } from "../../i18n";
import type { SnowNetwork, SnowStation } from "../../snow/stations";

type MeteoSwissNetwork = Extract<SnowNetwork, `meteoswiss-${string}`>;

const DATA = "https://data.geo.admin.ch";

const NETWORKS = {
  /** Every 10 minutes; the file `t_now` holds today's values (UTC). */
  "meteoswiss-automatic": {
    collection: "ogd-smn",
    parameter: "htoauts0",
    file: "t_now",
    param: "messwerte-schneehoehe-automatisch-10min",
  },
  /** Read by an observer each morning at 06 UTC; the file `d_recent` holds this year's days. */
  "meteoswiss-manual": {
    collection: "ogd-nime",
    parameter: "hto000d0",
    file: "d_recent",
    param: "messwerte-gesamtschnee-1d",
  },
} as const satisfies Record<MeteoSwissNetwork, unknown>;

export const METEOSWISS_NETWORKS = Object.keys(NETWORKS) as MeteoSwissNetwork[];

export function stationListUrl(network: MeteoSwissNetwork): string {
  const { collection } = NETWORKS[network];
  return `${DATA}/ch.meteoschweiz.${collection}/${collection}_meta_stations.csv`;
}

export function inventoryUrl(network: MeteoSwissNetwork): string {
  const { collection } = NETWORKS[network];
  return `${DATA}/ch.meteoschweiz.${collection}/${collection}_meta_datainventory.csv`;
}

export function stationDataUrl(network: MeteoSwissNetwork, code: string): string {
  const { collection, file } = NETWORKS[network];
  const id = code.toLowerCase();
  return `${DATA}/ch.meteoschweiz.${collection}/${id}/${collection}_${id}_${file}.csv`;
}

const MEASURED_VALUES: Record<Locale, string> = {
  de: "https://www.meteoschweiz.admin.ch/service-und-publikationen/applikationen/messwerte.html",
  fr: "https://www.meteosuisse.admin.ch/services-et-publications/applications/valeurs-mesurees.html",
  it: "https://www.meteosvizzera.admin.ch/servizi-e-pubblicazioni/applicazioni/valori-attuali.html",
  en: "https://www.meteoswiss.admin.ch/services-and-publications/applications/measurement-values.html",
};

/** The station's snow depth in MeteoSwiss's app of measured values (`param`: the network's snow depth). */
export function stationPageUrl(network: MeteoSwissNetwork, code: string, language: Locale): string {
  return `${MEASURED_VALUES[language]}#param=${NETWORKS[network].param}&station=${code}&table=false`;
}

/** Rows of a semicolon-separated file, by column name. */
function rows(text: string): Record<string, string>[] {
  const [header, ...lines] = text.replace(/^﻿/, "").split(/\r?\n/);
  const columns = (header ?? "").split(";");
  return lines
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const fields = line.split(";");
      return Object.fromEntries(columns.map((column, i) => [column, fields[i]?.trim() ?? ""]));
    });
}

/** "16.12.2026 07:30" (UTC) → ISO; null for anything else. */
function utc(timestamp: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/.exec(timestamp);
  if (!match) {
    return null;
  }
  const [, day, month, year, hour, minute] = match;
  return `${year}-${month}-${day}T${hour}:${minute}:00.000Z`;
}

/**
 * The stations of a network that still measure snow depth: in the inventory with the network's
 * snow depth parameter and no end date.
 */
export function parseMeteoSwissStations(
  stationsCsv: string,
  inventoryCsv: string,
  network: MeteoSwissNetwork,
): SnowStation[] {
  const { parameter } = NETWORKS[network];
  const measuring = new Set(
    rows(inventoryCsv)
      .filter((row) => row.parameter_shortname === parameter && row.data_till === "")
      .map((row) => row.station_abbr),
  );
  return rows(stationsCsv).flatMap((row): SnowStation[] => {
    const code = row.station_abbr ?? "";
    const elevation = Number(row.station_height_masl);
    const lon = Number(row.station_coordinates_wgs84_lon);
    const lat = Number(row.station_coordinates_wgs84_lat);
    if (!measuring.has(code) || ![elevation, lon, lat].every(Number.isFinite) || !row.station_height_masl) {
      return [];
    }
    return [
      { network, code, name: row.station_name ?? code, elevationM: Math.round(elevation), position: { lon, lat } },
    ];
  });
}

/** The latest snow depth in a station's data file; null when it has none. */
export function latestMeteoSwissDepth(
  csv: string,
  network: MeteoSwissNetwork,
): { depthCm: number; measuredAt: string } | null {
  const { parameter } = NETWORKS[network];
  let latest: { depthCm: number; measuredAt: string } | null = null;
  for (const row of rows(csv)) {
    const value = row[parameter] ?? "";
    const at = utc(row.reference_timestamp ?? "");
    if (value === "" || at === null || !Number.isFinite(Number(value))) {
      continue;
    }
    // A manual station's day is stamped 00:00; its snow depth is read at 06 UTC that morning.
    const measuredAt = network === "meteoswiss-manual" ? at.replace("T00:00", "T06:00") : at;
    if (latest === null || measuredAt > latest.measuredAt) {
      latest = { depthCm: Math.round(Number(value)), measuredAt };
    }
  }
  return latest;
}

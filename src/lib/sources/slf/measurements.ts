/**
 * SLF's measurement API (public endpoints, CC BY 4.0): the automatic IMIS stations and the
 * manual stations (study plots), and their measurements of the last 24 hours. Only the snow
 * depth (`HS`, cm) is read. Each station links its page on SLF's White Risk.
 */
import { z } from "zod";
import type { Locale } from "../../i18n";
import type { SnowNetwork, SnowStation } from "../../snow/stations";

export const MEASUREMENT_API = "https://measurement-api.slf.ch/public/api";

/** The API's path for each of SLF's networks. */
export const SLF_NETWORKS = { "slf-imis": "imis", "slf-manual": "study-plot" } as const satisfies Partial<
  Record<SnowNetwork, string>
>;
export type SlfNetwork = keyof typeof SLF_NETWORKS;

/** White Risk's name for each network, in a station's address. */
const WHITE_RISK_NETWORKS = { "slf-imis": "IMIS", "slf-manual": "BEOB" } as const satisfies Record<SlfNetwork, string>;

/** The station's measured values on White Risk, e.g. `https://whiterisk.ch/de/conditions/measurements/station/IMIS/TUM2`. */
export function slfStationUrl(network: SlfNetwork, code: string, language: Locale): string {
  return `https://whiterisk.ch/${language}/conditions/measurements/station/${WHITE_RISK_NETWORKS[network]}/${code}`;
}

/** IMIS station types that measure snow depth (wind stations on ridges and drift gauges don't). */
const SNOW_TYPES = new Set(["SNOW_FLAT", "SNOW_SLOPE"]);

const stationsSchema = z.array(
  z.object({
    code: z.string(),
    label: z.string(),
    lon: z.number(),
    lat: z.number(),
    elevation: z.number(),
    type: z.string().optional(),
  }),
);

const measurementsSchema = z.array(
  z.object({
    station_code: z.string(),
    measure_date: z.string(),
    HS: z.number().nullable().optional(),
  }),
);

/** The stations of a network that measure snow depth. */
export function parseSlfStations(body: unknown, network: SlfNetwork): SnowStation[] {
  return stationsSchema
    .parse(body)
    .filter((station) => network !== "slf-imis" || (station.type !== undefined && SNOW_TYPES.has(station.type)))
    .map((station) => ({
      network,
      code: station.code,
      name: station.label,
      elevationM: Math.round(station.elevation),
      position: { lon: station.lon, lat: station.lat },
    }));
}

/** Each station's latest snow depth in the measurements: station code → depth (cm) and time. */
export function latestSlfDepths(body: unknown): Map<string, { depthCm: number; measuredAt: string }> {
  const latest = new Map<string, { depthCm: number; measuredAt: string }>();
  for (const row of measurementsSchema.parse(body)) {
    if (row.HS === null || row.HS === undefined) {
      continue;
    }
    const known = latest.get(row.station_code);
    if (!known || Date.parse(row.measure_date) > Date.parse(known.measuredAt)) {
      // IMIS data is unchecked: a sensor over bare ground can read a little below zero.
      latest.set(row.station_code, {
        depthCm: Math.max(0, Math.round(row.HS)),
        measuredAt: new Date(row.measure_date).toISOString(),
      });
    }
  }
  return latest;
}

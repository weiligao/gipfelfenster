import type { Sourced } from "../sourced";
import type { TourGeometry } from "./summary";

/** A tour's route as its source has it, for a GPX file. */
export interface TourTrack {
  title: string;
  source: Sourced<unknown>["source"];
  license: Sourced<unknown>["license"];
  /** Longitude, latitude and, if the source has it, the elevation in meters. */
  line: readonly (readonly number[])[];
  waypoints: TourGeometry["waypoints"];
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (text: string) => text.replace(/[&<>"]/g, (character) => ENTITIES[character] ?? character);

const at = (lon = 0, lat = 0) => `lat="${lat}" lon="${lon}"`;
const elevation = (meters: number | null | undefined) =>
  typeof meters === "number" ? `<ele>${Math.round(meters)}</ele>` : "";

const waypointOf = ({ name, elevationM, position: { lon, lat } }: TourTrack["waypoints"][number]) =>
  `<wpt ${at(lon, lat)}>${elevation(elevationM)}<name>${escape(name)}</name></wpt>`;

/** A GPX 1.1 file: the route as a track, its waypoints, and where it comes from. */
export function toGpx({ title, source, license, line, waypoints }: TourTrack): string {
  const link = `<link href="${escape(source.url)}"><text>${escape(source.name)}</text></link>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Gipfelfenster" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata><name>${escape(title)}</name><copyright author="${escape(source.name)}">` +
      `<license>${escape(license.url)}</license></copyright>${link}</metadata>`,
    ...waypoints.map(waypointOf),
    `<trk><name>${escape(title)}</name>${link}<trkseg>`,
    ...line.map(([lon, lat, meters]) => `<trkpt ${at(lon, lat)}>${elevation(meters)}</trkpt>`),
    "</trkseg></trk>",
    "</gpx>",
    "",
  ].join("\n");
}

/** A file name every system takes: "Pigne d'Arolla: Von Süden" is "pigne-d-arolla-von-suden.gpx". */
export function gpxFileName(title: string): string {
  const name = title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-|-$/g, "");
  return `${name || "tour"}.gpx`;
}

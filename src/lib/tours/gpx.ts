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

const HEAD = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<gpx version="1.1" creator="Gipfelfenster" xmlns="http://www.topografix.com/GPX/1/1">',
];

const linkOf = ({ source }: TourTrack) =>
  `<link href="${escape(source.url)}"><text>${escape(source.name)}</text></link>`;

const waypointOf = ({ name, elevationM, position: { lon, lat } }: TourTrack["waypoints"][number]) =>
  `<wpt ${at(lon, lat)}>${elevation(elevationM)}<name>${escape(name)}</name></wpt>`;

/** `origin`: the elements that say where it comes from. */
const trackOf = ({ title, line }: TourTrack, origin: string) => [
  `<trk><name>${escape(title)}</name>${origin}<trkseg>`,
  ...line.map(([lon, lat, meters]) => `<trkpt ${at(lon, lat)}>${elevation(meters)}</trkpt>`),
  "</trkseg></trk>",
];

/** A GPX 1.1 file: the route as a track, its waypoints, and where it comes from. */
export function toGpx(track: TourTrack): string {
  const { title, source, license, waypoints } = track;
  return [
    ...HEAD,
    `<metadata><name>${escape(title)}</name><copyright author="${escape(source.name)}">` +
      `<license>${escape(license.url)}</license></copyright>${linkOf(track)}</metadata>`,
    ...waypoints.map(waypointOf),
    ...trackOf(track, linkOf(track)),
    "</gpx>",
    "",
  ].join("\n");
}

/**
 * Several routes one after another in one file: a track for each, so no line is drawn where they don't meet, and each
 * with its own source and license. A waypoint two of them share is there once.
 */
export function toCombinedGpx(title: string, tracks: readonly TourTrack[]): string {
  const waypoints = new Set(tracks.flatMap((track) => track.waypoints.map(waypointOf)));
  return [
    ...HEAD,
    `<metadata><name>${escape(title)}</name></metadata>`,
    ...waypoints,
    ...tracks.flatMap((track) => {
      const { source, license } = track;
      return trackOf(track, `<src>${escape(`${source.name}, ${license.name}, ${license.url}`)}</src>${linkOf(track)}`);
    }),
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

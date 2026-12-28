import { z } from "zod";
import { distanceKm, lonLatToLv95 } from "../../geo";
import { snowshoeTrailGrade } from "../../grades";
import type { ImportedLeg, ImportedPlace } from "../../tours/imported";
import type { LinePoint } from "../../tours/line";
import { namedEnd, waypointsAlong, type NamedPlaces } from "../../tours/named-places";
import { SWISSTOPO_MAP, TOUR_SOURCES } from "../../tours/sources";
import { readLine } from "../geopackage";

/**
 * Maps ASTRA's signposted snowshoe trails to tours, one per row of the file's only table. About half are
 * SchweizMobil's, with a page there; the others are signposted by the cantons and have none.
 */

const SCHWEIZMOBIL_PAGES = "https://schweizmobil.ch/de/schneeschuhwandern/route-";

const trailSchema = z.object({
  /** ASTRA's number of the trail; `NrR` is the one on the signs, which some of the cantons' don't have or share. */
  NrR_ID: z.string().min(1),
  NrR: z.string().nullable(),
  NameR: z.string().min(1),
  /** The places it passes, mostly from its start to its end: "Stichroute: Lenk–Iffigfall–Lenk", "Mörlialp - Mörliegg". */
  BeschreibR: z.string(),
  /** The names of its ends, or a signpost's number: "156284", "BE-97602". */
  AOrt: z.string(),
  ZOrt: z.string(),
  Richtung: z.enum(["beide", "nur in Richtung Start - Ziel"]),
  /** Ascent, descent and highest point in meters. */
  HoeheAufR: z.number(),
  HoeheAbR: z.number(),
  HoeheMaxR: z.number(),
  TechnikR: z.enum(["leicht", "mittel", "schwer"]),
  ChmURL_de: z.string().startsWith(SCHWEIZMOBIL_PAGES).nullable(),
  geom: z.instanceof(Uint8Array),
});

const SIGNPOST_NUMBER = /^([A-Z]{2}-)?\d+$/;

/** The first and last place of a description; none of one that isn't split, such as "Accès La Vacheries". */
function describedEnds(description: string): { start?: string; end?: string } {
  // A hyphen without spaces is most often part of a name: "Val-d'Illiez".
  const places = description
    .replace(/^Stichroute:/, "")
    .split(/–| - /)
    .map((place) => place.trim())
    .filter((place) => place !== "");
  return places.length > 1 ? { start: places[0], end: places.at(-1) } : {};
}

/** The ends of a loop lie together. */
const MAX_LOOP_GAP_KM = 0.2;

export interface MappedTrail {
  /** Its attributes as the source gives them, without the line. */
  attributes: Record<string, unknown>;
  leg: ImportedLeg;
}

/** The tours of the table's rows. Throws when a row isn't as expected: the data's format has changed. */
export function mapTrails(rows: readonly unknown[], places: NamedPlaces, asOf: string): MappedTrail[] {
  return rows.map((row) => mapTrail(trailSchema.parse(row), places, asOf));
}

/** The trail on swisstopo's map, which shows ASTRA's trails: the only page there is for one without SchweizMobil's. */
function mapPage(line: readonly LinePoint[]): string {
  const vertices = line.map((vertex) => lonLatToLv95(vertex));
  const middle = (axis: 0 | 1) => {
    const values = vertices.map((vertex) => vertex[axis]);
    return Math.round((Math.min(...values) + Math.max(...values)) / 2);
  };
  return `${SWISSTOPO_MAP}?lang=de&center=${middle(0)},${middle(1)}&z=6&topic=ech&layers=ch.astra.schneeschuhwanderwege`;
}

function mapTrail(trail: z.infer<typeof trailSchema>, places: NamedPlaces, asOf: string): MappedTrail {
  const { geom, ...attributes } = trail;
  const line = readLine(geom);
  const [first, last] = [line[0], line.at(-1)];
  if (!first || !last) {
    throw new Error(`Trail ${trail.NrR_ID} has an empty line`);
  }
  // SchweizMobil's own number, which is lower than any of ASTRA's: of two entries of one trail, its is listed.
  const externalId = trail.ChmURL_de?.slice(SCHWEIZMOBIL_PAGES.length) ?? trail.NrR_ID;
  const url = trail.ChmURL_de ?? mapPage(line);
  const place = (id: string, name: string, { lon, lat, elevationM }: LinePoint): ImportedPlace => ({
    externalId: `${externalId}-${id}`,
    name,
    elevationM,
    position: { lon, lat },
  });
  const isLoop = distanceKm(first, last) < MAX_LOOP_GAP_KM;
  const described = describedEnds(trail.BeschreibR);
  const nameOf = (name: string, instead: string) => (SIGNPOST_NUMBER.test(name) ? instead : name);
  const start = namedEnd(place("start", nameOf(trail.AOrt, described.start ?? "Start"), first), places);
  const end = namedEnd(place("end", nameOf(trail.ZOrt, described.end ?? "Ende"), last), places);
  const accessPoints = isLoop ? [start] : [start, end];
  const points = waypointsAlong(line, accessPoints, places).map(({ point }) => point);
  return {
    attributes,
    leg: {
      source: "snowshoe_trails",
      record: { kind: "trail", externalId },
      activity: "snowshoeing",
      title: trail.NameR,
      lang: "de",
      url,
      routeType: isLoop ? "round-trip" : "traverse",
      oneWay: trail.Richtung !== "beide",
      accessPoints,
      points,
      waypointOrder: {
        externalIds: [start, ...points, ...(isLoop ? [] : [end])].map((waypoint) => waypoint.externalId),
        method: "line",
      },
      line,
      ascentM: trail.HoeheAufR,
      descentM: trail.HoeheAbR,
      highestPointM: trail.HoeheMaxR,
      horizontalKm: null,
      aspects: [],
      grade: {
        value: snowshoeTrailGrade(trail.TechnikR),
        source: { name: TOUR_SOURCES.snowshoe_trails.name, url },
        license: TOUR_SOURCES.snowshoe_trails.license,
        asOf,
        method: "parsed",
      },
    },
  };
}

import { z } from "zod";
import { distanceKm, lonLatToLv95 } from "../../geo";
import { snowshoeTrailGrade } from "../../grades";
import type { ImportedLeg, ImportedPlace } from "../../tours/imported";
import type { LinePoint } from "../../tours/line";
import { namedEnd, UNNAMED, waypointsAlong, type NamedPlaces } from "../../tours/named-places";
import { SWISSTOPO_MAP, TOUR_SOURCES, type TourSource } from "../../tours/sources";
import type { TourActivity } from "../../tours/tour";
import { readLine } from "../geopackage";

/**
 * Maps ASTRA's signposted snowshoe and winter hiking trails to tours, one per row of the only table with trails in each
 * file. Some are SchweizMobil's, with a page there; the others are signposted by the cantons and have none.
 */

/** What differs between the files, besides the snowshoe trails' technique. */
export const TRAIL_SOURCES = {
  snowshoe_trails: {
    activity: "snowshoeing",
    pages: "https://schweizmobil.ch/de/schneeschuhwandern/route-",
    mapLayer: "ch.astra.schneeschuhwanderwege",
  },
  winter_trails: {
    activity: "winter_hiking",
    pages: "https://schweizmobil.ch/de/winterwandern/route-",
    mapLayer: "ch.astra.winterwanderwege",
  },
} as const satisfies Partial<Record<TourSource, { activity: TourActivity; pages: string; mapLayer: string }>>;

export type TrailSource = keyof typeof TRAIL_SOURCES;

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
  /** In kilometers. */
  LaengeR: z.number().positive(),
  /** Walking times in minutes, from the start to the end and in the other direction; 0 where none is stated. */
  ZeitStZiR: z.number().int().nonnegative(),
  ZeitZiStR: z.number().int().nonnegative(),
  ChmURL_de: z.string().nullable(),
  geom: z.instanceof(Uint8Array),
});

const snowshoeTrailSchema = trailSchema.extend({ TechnikR: z.enum(["leicht", "mittel", "schwer"]) });

/** The columns the import reads, as each file has them. */
export const TRAIL_COLUMNS: Record<TrailSource, readonly string[]> = {
  snowshoe_trails: Object.keys(snowshoeTrailSchema.shape),
  winter_trails: Object.keys(trailSchema.shape),
};

type Trail = z.infer<typeof trailSchema>;

/** Not a name: a signpost's number, such as "BE-97602", or a code, such as "_VZ GR-L_1257_431" or only "_". */
const NOT_A_NAME = /^(([A-Z]{2}-)?\d+$|_)/;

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
export function mapTrails(
  source: TrailSource,
  rows: readonly unknown[],
  places: NamedPlaces,
  asOf: string,
): MappedTrail[] {
  return rows.map((row) => {
    if (source === "winter_trails") {
      return mapTrail(source, trailSchema.parse(row), places);
    }
    const trail = snowshoeTrailSchema.parse(row);
    const { attributes, leg } = mapTrail(source, trail, places);
    const { name, license } = TOUR_SOURCES[source];
    const value = snowshoeTrailGrade(trail.TechnikR);
    return {
      attributes,
      leg: { ...leg, grade: { value, source: { name, url: leg.url }, license, asOf, method: "parsed" } },
    };
  });
}

/** The trail on swisstopo's map, which shows ASTRA's trails: the only page there is for one without SchweizMobil's. */
function mapPage(line: readonly LinePoint[], layer: string): string {
  const vertices = line.map((vertex) => lonLatToLv95(vertex));
  const middle = (axis: 0 | 1) => {
    const values = vertices.map((vertex) => vertex[axis]);
    return Math.round((Math.min(...values) + Math.max(...values)) / 2);
  };
  return `${SWISSTOPO_MAP}?lang=de&center=${middle(0)},${middle(1)}&z=6&topic=ech&layers=${layer}`;
}

/** What both files say of a trail, so without a grade. */
function mapTrail(source: TrailSource, trail: Trail, places: NamedPlaces): MappedTrail {
  const { geom, ...attributes } = trail;
  const { activity, pages, mapLayer } = TRAIL_SOURCES[source];
  const line = readLine(geom);
  const [first, last] = [line[0], line.at(-1)];
  if (!first || !last) {
    throw new Error(`Trail ${trail.NrR_ID} has an empty line`);
  }
  if (trail.ChmURL_de !== null && !trail.ChmURL_de.startsWith(pages)) {
    throw new Error(`Trail ${trail.NrR_ID} has an unknown page: ${trail.ChmURL_de}`);
  }
  // SchweizMobil's own number, which is lower than any of ASTRA's: of two entries of one trail, its is listed.
  const externalId = trail.ChmURL_de?.slice(pages.length) ?? trail.NrR_ID;
  const place = (id: string, name: string, { lon, lat, elevationM }: LinePoint): ImportedPlace => ({
    externalId: `${externalId}-${id}`,
    name,
    elevationM,
    position: { lon, lat },
  });
  const isLoop = distanceKm(first, last) < MAX_LOOP_GAP_KM;
  const described = describedEnds(trail.BeschreibR);
  const nameOf = (name: string, instead: string) => (NOT_A_NAME.test(name) ? instead : name);
  const start = namedEnd(place("start", nameOf(trail.AOrt, described.start ?? UNNAMED.start), first), places);
  const end = namedEnd(place("end", nameOf(trail.ZOrt, described.end ?? UNNAMED.end), last), places);
  const accessPoints = isLoop ? [start] : [start, end];
  const oneWay = trail.Richtung !== "beide";
  const points = waypointsAlong(line, accessPoints, places).map(({ point }) => point);
  return {
    attributes,
    leg: {
      source,
      record: { kind: "trail", externalId },
      activity,
      title: trail.NameR,
      lang: "de",
      url: trail.ChmURL_de ?? mapPage(line, mapLayer),
      routeType: isLoop ? "round-trip" : "traverse",
      oneWay,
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
      stated: {
        walkingMin: trail.ZeitStZiR || null,
        walkingBackMin: oneWay ? null : trail.ZeitZiStR || null,
        distanceKm: trail.LaengeR,
      },
      aspects: [],
      grade: null,
    },
  };
}

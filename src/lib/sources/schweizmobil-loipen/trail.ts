import { z } from "zod";
import { lv95ToLonLat } from "../../geo";
import { crossCountryGrade } from "../../grades";
import type { SkiStyle } from "../../ski-styles";
import type { ImportedLeg } from "../../tours/imported";
import type { NamedPlaces } from "../../tours/named-places";
import { signpostedCourse } from "../../tours/signposted-course";
import { TOUR_SOURCES } from "../../tours/sources";
import { UNKNOWN_LANGUAGE } from "../../tours/titles";
import { distanceM, readParts, type Vertex } from "../geopackage";

/**
 * Maps SchweizMobil's cross-country trails to tours. The data has no technique, no skiing time and nothing on
 * whether a trail is open: only its page on SchweizMobil does. The style comes from another source (../myswitzerland).
 */

const SOURCE = "cross_country_trails";

const trailSchema = z.object({
  /** The number on the signs, and of the trail's page. */
  NrR: z.string().regex(/^\d+$/),
  NameR: z.string().min(1),
  /** A trail with another way back has a second row for it, with the same values. */
  Abwicklung: z.enum(["Hinweg", "Rückweg", "Identischer Hin- und Rückweg"]),
  /** The names of its ends. */
  AOrt: z.string().min(1),
  ZOrt: z.string().min(1),
  Richtung: z.enum(["beide", "nur in Richtung Start - Ziel"]),
  /** Ascent and descent in meters. */
  HoeheAufR: z.number(),
  HoeheAbR: z.number(),
  /** In kilometers. */
  LaengeR: z.number().positive(),
  /** Of length and climb, see `crossCountryGrade`. */
  KonditionR: z.enum(["easy", "medium", "difficult"]),
  geom: z.instanceof(Uint8Array),
});

/** The columns the import reads. */
export const TRAIL_COLUMNS: readonly string[] = Object.keys(trailSchema.shape);

type Trail = z.infer<typeof trailSchema>;

/** The widest gap within a line: in December 2026 one has 54 m, at a road. */
const MAX_GAP_M = 100;

/**
 * A line's parts end to end. A few trails have them out of order or turned around: then the nearest part follows.
 * Throws when a gap remains, as the line would then cut across the terrain.
 */
function joinParts(id: string, [first = [], ...rest]: readonly Vertex[][]): Vertex[] {
  const line = [...first];
  while (rest.length > 0) {
    const end = line.at(-1);
    if (!end) {
      throw new Error(`Trail ${id} has an empty line`);
    }
    const options = rest.flatMap((part, index) =>
      [part, part.toReversed()].map((vertices) => ({
        index,
        vertices,
        gapM: vertices[0] ? distanceM(end, vertices[0]) : Infinity,
      })),
    );
    // The source's order, where it fits.
    const next =
      options[0] && options[0].gapM <= MAX_GAP_M ? options[0] : options.toSorted((a, b) => a.gapM - b.gapM)[0];
    if (!next || next.gapM > MAX_GAP_M) {
      throw new Error(`Trail ${id} has a gap of ${Math.round(next?.gapM ?? 0)} m in its line`);
    }
    line.push(...next.vertices.slice(next.gapM === 0 ? 1 : 0));
    rest.splice(next.index, 1);
  }
  return line;
}

export interface MappedTrail {
  /** Its attributes as the source gives them, without the line. */
  attributes: Record<string, unknown>;
  leg: ImportedLeg;
}

/** What the rows lack: the names of places, each trail's styles by its number, and when both were read. */
interface TrailContext {
  places: NamedPlaces;
  styles: ReadonlyMap<string, SkiStyle[]>;
  asOf: string;
}

/** The tours of the table's rows. Throws when a row isn't as expected: the data's format has changed. */
export function mapTrails(rows: readonly unknown[], context: TrailContext): MappedTrail[] {
  return rows
    .map((row) => trailSchema.parse(row))
    .filter(({ Abwicklung }) => Abwicklung !== "Rückweg")
    .map((trail) => mapTrail(trail, context));
}

function mapTrail({ geom, ...trail }: Trail, { places, styles, asOf }: TrailContext): MappedTrail {
  const { name, license } = TOUR_SOURCES[SOURCE];
  const url = `https://schweizmobil.ch/de/langlaufen/route-${trail.NrR}`;
  const line = joinParts(trail.NrR, readParts(geom)).map(([east, north, elevationM]) => ({
    ...lv95ToLonLat([east, north]),
    elevationM,
  }));
  return {
    attributes: trail,
    leg: {
      source: SOURCE,
      record: { kind: "trail", externalId: trail.NrR },
      activity: "cross_country_skiing",
      title: trail.NameR,
      lang: UNKNOWN_LANGUAGE,
      url,
      oneWay: trail.Richtung !== "beide",
      ...signpostedCourse(trail.NrR, { line, from: trail.AOrt, to: trail.ZOrt }, places),
      ascentM: trail.HoeheAufR,
      descentM: trail.HoeheAbR,
      highestPointM: Math.round(Math.max(...line.map(({ elevationM }) => elevationM))),
      stated: { walkingMin: null, walkingBackMin: null, distanceKm: trail.LaengeR },
      aspects: [],
      skiStyles: styles.get(trail.NrR) ?? [],
      grade: {
        value: crossCountryGrade(trail.KonditionR),
        source: { name, url },
        license,
        asOf,
        method: "stated",
      },
    },
  };
}

import { z } from "zod";
import { distanceKm, lv95ToLonLat, type LonLat } from "../../geo";
import { alongKm } from "../../tours/line";
import { lettersApart, SPELLING } from "../../tours/place-names";
import type { GradedFerrata } from "../openstreetmap/via-ferratas";

/**
 * swisstopo's via ferratas: the pieces of road of that type in swissTLM3D, which have a line but no name on
 * geo.admin.ch, and their names in swissNAMES3D's table of lines. OpenStreetMap grades them.
 */

/** Its type of road in swissTLM3D (`objektart`), which only its via ferratas have. */
export const VIA_FERRATA_TYPE = "22";

const pieceSchema = z.object({
  geometry: z.object({
    type: z.literal("MultiLineString"),
    coordinates: z.array(z.array(z.tuple([z.number(), z.number()]).rest(z.number())).min(2)),
  }),
});

export function parsePieces(features: readonly unknown[]): LonLat[][] {
  return features.flatMap((feature) =>
    pieceSchema.parse(feature).geometry.coordinates.map((line) => line.map(([lon, lat]) => ({ lon, lat }))),
  );
}

/** A name of a road, on one of its pieces. All pieces of one road share the name's ID. */
export interface RoadName {
  id: string;
  name: string;
  position: LonLat;
}

const COLUMNS = ["NAME", "STATUS", "NAME_UUID", "OBJEKTART", "E", "N"] as const;

/** The official names of roads in swissNAMES3D's table of lines, a CSV file with semicolons and no quotes. */
export function parseRoadNames(csv: string): RoadName[] {
  const [header = "", ...lines] = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  const names = header.split(";");
  const missing = COLUMNS.filter((column) => !names.includes(column));
  if (missing.length > 0) {
    throw new Error(`The names of lines have no column ${missing.join(", ")}`);
  }
  return lines.flatMap((line) => {
    const values = line.split(";");
    const value = (column: (typeof COLUMNS)[number]) => values[names.indexOf(column)] ?? "";
    return value("OBJEKTART") === "Strasse" && value("STATUS") === "offiziell"
      ? [
          {
            id: value("NAME_UUID").replace(/[{}]/g, "").toLowerCase(),
            name: value("NAME"),
            position: lv95ToLonLat([Number(value("E")), Number(value("N"))]),
          },
        ]
      : [];
  });
}

export interface Ferrata {
  id: string;
  name: string;
  pieces: LonLat[][];
}

/** What is farther isn't compared, to save time: the longest piece is 2 km. */
const NEARBY_KM = 5;
/** A name lies on its piece. */
const ON_PIECE_KM = 0.03;

/** The named via ferratas. A piece without a name of its own belongs to the one it touches; one that touches none is left out. */
export function namedFerratas(pieces: readonly LonLat[][], names: readonly RoadName[]): Ferrata[] {
  const ferratas = new Map<string, Ferrata>();
  const unnamed: LonLat[][] = [];
  for (const piece of pieces) {
    const [nearest] = names
      .filter(({ position }) => piece[0] && distanceKm(position, piece[0]) <= NEARBY_KM)
      .map((name) => ({ name, km: kmToLine(name.position, piece) }))
      .sort((a, b) => a.km - b.km);
    if (!nearest || nearest.km > ON_PIECE_KM) {
      unnamed.push(piece);
      continue;
    }
    const { id, name } = nearest.name;
    const known = ferratas.get(id);
    if (known) {
      known.pieces.push(piece);
    } else {
      ferratas.set(id, { id, name, pieces: [piece] });
    }
  }
  for (const piece of unnamed) {
    const touching = [...ferratas.values()].find(({ pieces }) =>
      piece.some((vertex) => pieces.some((other) => kmToLine(vertex, other) <= ON_PIECE_KM)),
    );
    touching?.pieces.push(piece);
  }
  return [...ferratas.values()];
}

/** Between two pieces of a via ferrata there can be a path. */
const MAX_GAP_KM = 0.3;

/** The pieces as one line, in either direction: joined at their nearest ends. Where a gap is too wide, the longest part. */
export function joined({ pieces }: Ferrata): LonLat[] {
  const parts = pieces.map((piece) => [...piece]);
  for (;;) {
    let best: { a: number; b: number; line: LonLat[]; km: number } | null = null;
    for (const [a, first] of parts.entries()) {
      for (const [b, second] of parts.entries()) {
        if (a >= b) {
          continue;
        }
        for (const from of [first, first.toReversed()]) {
          for (const to of [second, second.toReversed()]) {
            const [end, start] = [from.at(-1), to[0]];
            const km = end && start ? distanceKm(end, start) : Infinity;
            if (km <= MAX_GAP_KM && km < (best?.km ?? Infinity)) {
              best = { a, b, line: [...from, ...to], km };
            }
          }
        }
      }
    }
    if (!best) {
      return parts.toSorted((a, b) => (alongKm(b).at(-1) ?? 0) - (alongKm(a).at(-1) ?? 0))[0] ?? [];
    }
    const { a, b, line } = best;
    parts.splice(b, 1);
    parts.splice(a, 1, line);
  }
}

/** How far a place is from a line; the via ferratas' vertices are a few meters apart, but not everywhere. */
export function kmToLine(place: LonLat, line: readonly LonLat[]): number {
  if (line.length === 1 && line[0]) {
    return distanceKm(place, line[0]);
  }
  const east = 111.32 * Math.cos((place.lat * Math.PI) / 180);
  const to = ({ lon, lat }: LonLat) => [(lon - place.lon) * east, (lat - place.lat) * 111.2] as const;
  let nearest = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    if (!a || !b) {
      continue;
    }
    const [[ax, ay], [bx, by]] = [to(a), to(b)];
    const [dx, dy] = [bx - ax, by - ay];
    const along = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    nearest = Math.min(nearest, Math.hypot(ax + along * dx, ay + along * dy));
  }
  return nearest;
}

/**
 * OpenStreetMap's line of a via ferrata runs this near swisstopo's for at least half of one of the two: one is often
 * drawn with a part of the approach, or in several pieces.
 */
const SAME_LINE_KM = 0.05;
const SAME_LINE_SHARE = 0.5;

const shareNear = (km: readonly number[]) => km.filter((away) => away <= SAME_LINE_KM).length / km.length;
const mean = (km: readonly number[]) => km.reduce((sum, away) => sum + away, 0) / km.length;

/**
 * OpenStreetMap's entries of each via ferrata, by its ID. Each belongs to one: to the one with its name, whose line it
 * only has to touch, else to the nearest.
 */
export function gradesOf(ferratas: readonly Ferrata[], graded: readonly GradedFerrata[]): Map<string, GradedFerrata[]> {
  const found = new Map<string, GradedFerrata[]>();
  for (const entry of graded) {
    const [nearest] = ferratas
      .filter(({ pieces }) =>
        pieces.some(([first]) => first && distanceKm(first, entry.vertices[0] ?? first) <= NEARBY_KM),
      )
      .map(({ id, name, pieces }) => {
        const away = entry.vertices.map((vertex) => Math.min(...pieces.map((piece) => kmToLine(vertex, piece))));
        const back = pieces.flat().map((vertex) => kmToLine(vertex, entry.vertices));
        return {
          id,
          hasName: entry.name !== null && sharesWord(name, entry.name),
          share: Math.max(shareNear(away), shareNear(back)),
          km: Math.min(mean(away), mean(back)),
        };
      })
      .filter(({ hasName, share }) => share >= SAME_LINE_SHARE || (hasName && share > 0))
      .sort((a, b) => Number(b.hasName) - Number(a.hasName) || a.km - b.km);
    if (nearest) {
      found.set(nearest.id, [...(found.get(nearest.id) ?? []), entry]);
    }
  }
  return found;
}

/** The entry with the grade of a whole via ferrata: the hardest route (relation), else the hardest of its parts. */
export function hardest(entries: readonly GradedFerrata[]): GradedFerrata | null {
  const routes = entries.filter(({ type }) => type === "relation");
  return (routes.length > 0 ? routes : entries).toSorted((a, b) => b.level - a.level)[0] ?? null;
}

interface KnownPlace {
  name: string;
  position: LonLat;
}

/** A via ferrata Camptocamp has: its title, and its places and line. */
export interface KnownFerrata {
  /** Its ID at Camptocamp. */
  externalId: string;
  title: string;
  hasGrade: boolean;
  /** Its summits, huts and so on. */
  points: KnownPlace[];
  /** Where it starts and ends: only their names count, as several via ferratas start at one car park. */
  starts: KnownPlace[];
  line: LonLat[] | null;
}

/** This near, it is the same whatever its name: all that share no word are within 5 m, and the nearest other one is 96 m away. */
const SAME_PLACE_KM = 0.05;
/** With a word of its name it may be farther, as Camptocamp's point is often a summit or the village: up to 1.01 km. */
const SAME_NAME_KM = 1.5;

/** What a via ferrata is called everywhere: tells none apart. */
const GENERIC = /^(ferrata|klettersteig|senda|enferrada|ferrada)$/;
const MIN_LETTERS = 4;

const wordsOf = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => word.length >= MIN_LETTERS && !GENERIC.test(word));

/** Whether two names share a word, however spelled, or as a part of one: «Chäligang» and «Chälligang», «Rigidalstock» and «Rigidalstockgrat». */
export function sharesWord(a: string, b: string): boolean {
  const others = wordsOf(b);
  return wordsOf(a).some((word) =>
    others.some(
      (other) =>
        word.includes(other) ||
        other.includes(word) ||
        lettersApart(word, other) <= SPELLING * Math.min(word.length, other.length),
    ),
  );
}

/** Camptocamp's entries of a via ferrata; `names` are swisstopo's and OpenStreetMap's. */
export function knownAs({ pieces }: Ferrata, names: readonly string[], known: readonly KnownFerrata[]): KnownFerrata[] {
  const away = (place: LonLat) => Math.min(...pieces.map((piece) => kmToLine(place, piece)));
  return known.filter(({ title, points, starts, line }) => {
    // Both ways: a stored line has vertices only where it bends.
    const lineKm = line
      ? Math.min(...line.map(away), ...pieces.flat().map((vertex) => kmToLine(vertex, line)))
      : Infinity;
    if (Math.min(lineKm, ...points.map(({ position }) => away(position))) <= SAME_PLACE_KM) {
      return true;
    }
    const near = [...points, ...starts].filter(({ position }) => away(position) <= SAME_NAME_KM);
    return (
      (near.length > 0 || lineKm <= SAME_NAME_KM) &&
      [title, ...near.map((place) => place.name)].some((known) => names.some((name) => sharesWord(name, known)))
    );
  });
}

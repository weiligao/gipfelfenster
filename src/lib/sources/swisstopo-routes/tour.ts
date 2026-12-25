import { z } from "zod";
import { lv95ToLonLat } from "../../geo";
import { sacSkiGrade, sacSnowshoeGrade, type Grade } from "../../grades";
import {
  distinctEnds,
  type ImportedEnd,
  type ImportedLeg,
  type ImportedPlace,
  type ImportedPoint,
} from "../../tours/imported";
import { alongKm } from "../../tours/line";
import { namedEnd, kmToNamed, targetKind, waypointsAlong, type NamedPlaces } from "../../tours/named-places";
import { isSacHut, SAC_PAGES, sacTarget } from "../../tours/sac";
import { TOUR_SOURCES } from "../../tours/sources";
import type { TourActivity } from "../../tours/tour";
import { readParts, type Vertex } from "../geopackage";
import { closestTo, placeTarget, type Extent, type Placement, type Stated } from "./placement";
import { waysThrough } from "./ways";

/**
 * Maps the ski and snowshoe routes of swisstopo's maps, made with the SAC, to tours: two
 * files with a table of the same columns each. Only routes with a page in the SAC's route portal are
 * read; the others have neither name nor grade.
 */

export const SWISSTOPO_FILES = {
  ski: { table: "ski_routes_2056", activity: "skitouring", grade: sacSkiGrade },
  snowshoe: { table: "snowshoe_routes_2056", activity: "snowshoeing", grade: sacSnowshoeGrade },
} as const satisfies Record<
  string,
  { table: string; activity: TourActivity; grade: (original: string) => Grade | null }
>;

export type SwisstopoFile = keyof typeof SWISSTOPO_FILES;

const rowSchema = z.object({
  /** The route's number in the SAC's route portal. */
  sacid: z.number().int(),
  /** In one of the languages; `name_de`, `name_fr` and `name_it` are empty without a translation. */
  name: z.string(),
  name_de: z.string().nullable(),
  name_fr: z.string().nullable(),
  name_it: z.string().nullable(),
  target_name: z.string(),
  target_altitude: z.number(),
  ascent_altitude: z.number().nullable(),
  descent_altitude: z.number().nullable(),
  difficulty_de: z.string(),
  url_sac_de: z.string().startsWith(SAC_PAGES),
  geom: z.instanceof(Uint8Array),
});

export interface SwisstopoRoute {
  file: SwisstopoFile;
  row: Omit<z.infer<typeof rowSchema>, "geom">;
  /** The parts of its line in LV95, each with a vertex at least every `STEP_M`; most have one. */
  parts: Vertex[][];
}

/** As the elevation model's grid. */
const STEP_M = 25;

/** The table's rows. Throws when one isn't as expected: the data's format has changed. */
export function parseRoutes(file: SwisstopoFile, rows: readonly unknown[]): SwisstopoRoute[] {
  return rows.map((raw) => {
    const { geom, ...row } = rowSchema.parse(raw);
    return { file, row, parts: readParts(geom).map(densify) };
  });
}

/** The line with places between vertices that are more than `STEP_M` apart. */
function densify(line: readonly Vertex[]): Vertex[] {
  return line.flatMap((to, i) => {
    const from = line[i - 1];
    if (!from) {
      return [to];
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / STEP_M));
    return Array.from({ length: steps }, (_, step): Vertex => {
      const share = (step + 1) / steps;
      return [from[0] + share * (to[0] - from[0]), from[1] + share * (to[1] - from[1]), 0];
    });
  });
}

export interface MappedRoute {
  /** Its attributes as the source gives them, without the line. */
  attributes: Record<string, unknown>;
  leg: ImportedLeg;
}

const LANGUAGES = ["de", "fr", "it"] as const;

/** How far above the target the line may seem to go: the elevation model's error. */
const MAX_ABOVE_TARGET_M = 40;

const elevationsOf = (way: readonly Vertex[]) => way.map(([, , elevationM]) => elevationM);

/** The parts with the elevation of each vertex; `elevations` are those of all parts in turn. */
function withElevations(parts: readonly (readonly Vertex[])[], elevations: readonly number[]): Vertex[][] {
  let i = 0;
  return parts.map((part) => part.map(([east, north]): Vertex => [east, north, elevations[i++] ?? NaN]));
}

const isRoundTrip = ({ shape }: Placement) => shape === "out-and-back" || shape === "loop";

const distance = (a: Vertex, b: Vertex) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function extentOf(way: readonly Vertex[]): Extent {
  const [first, last] = [way[0], way.at(-1)];
  return {
    lengthM: way.reduce((sum, vertex, i) => sum + distance(way[i - 1] ?? vertex, vertex), 0),
    gapM: first && last ? distance(first, last) : 0,
  };
}

/**
 * The way through the line that fits the stated values best, first of all one that reaches the target.
 * Of those that fit alike, a round trip (two starts for one summit aren't a traverse), then the longest,
 * which has most of what is drawn. Null when the line has a gap.
 */
function bestWay(
  parts: readonly (readonly Vertex[])[],
  stated: Stated,
): { way: readonly Vertex[]; placement: Placement } | null {
  const vertices = parts.flat();
  const target = vertices[closestTo(elevationsOf(vertices), stated.targetM)];
  const ways = target ? waysThrough(parts, target) : [];
  const [best] = ways
    .map((way) => ({ way, placement: placeTarget(elevationsOf(way), extentOf(way), stated) }))
    .toSorted(
      (a, b) =>
        Number(b.placement.reachesTarget) - Number(a.placement.reachesTarget) ||
        a.placement.difference - b.placement.difference ||
        Number(isRoundTrip(b.placement)) - Number(isRoundTrip(a.placement)) ||
        b.way.length - a.way.length,
    );
  return best ?? null;
}

/**
 * The tour of a route; `elevations` are those of its parts' vertices in turn, null outside the elevation
 * model. Where they are missing or the line has a gap, only the target is known, not where the tour starts.
 */
export function mapRoute(
  { file, row, parts }: SwisstopoRoute,
  elevations: readonly (number | null)[],
  places: NamedPlaces,
  asOf: string,
): MappedRoute {
  const { activity, grade } = SWISSTOPO_FILES[file];
  const externalId = `${file}-${row.sacid}`;
  const name = row.name_de ?? row.name;
  const isHut = isSacHut(sacTarget(row.url_sac_de) ?? 0);
  const stated = {
    targetM: row.target_altitude,
    isHut,
    ascentM: row.ascent_altitude,
    descentM: row.descent_altitude,
  };
  const known = elevations.filter((elevationM) => elevationM !== null);
  const vertices = parts.flat();
  const best = known.length === vertices.length ? bestWay(withElevations(parts, known), stated) : null;
  const kindOf = (target: ImportedPlace) =>
    isHut ? "hut" : targetKind({ ...target, elevationM: stated.targetM }, places);
  const course = best
    ? courseOf(best, { externalId, targetName: row.target_name, stated, places, kindOf })
    : targetOnly(vertices, elevations, { externalId, targetName: row.target_name, stated, places, kindOf });
  const parsed = grade(row.difficulty_de);
  return {
    attributes: row,
    leg: {
      source: "swisstopo",
      record: { kind: `${file}-route`, externalId },
      activity,
      title: `${row.target_name}: ${name}`,
      lang: LANGUAGES.find((lang) => row[`name_${lang}`] === name) ?? "en",
      url: row.url_sac_de,
      ...course,
      days: [1],
      ascentM: row.ascent_altitude,
      descentM: row.descent_altitude,
      horizontalKm: null,
      aspects: [],
      grade: parsed && {
        value: parsed,
        source: { name: TOUR_SOURCES.swisstopo.name, url: row.url_sac_de },
        license: TOUR_SOURCES.swisstopo.license,
        asOf,
        method: "stated",
      },
    },
  };
}

type Course = Pick<
  ImportedLeg,
  "routeType" | "oneWay" | "accessPoints" | "points" | "waypointOrder" | "line" | "highestPointM"
>;

interface CourseOptions {
  externalId: string;
  targetName: string;
  stated: Stated;
  kindOf: (target: ImportedPlace) => "hut" | "pass" | "summit";
}

const placeOf = (externalId: string, name: string, [east, north, elevationM]: Vertex): ImportedPlace => ({
  externalId,
  name,
  elevationM,
  position: lv95ToLonLat([east, north]),
});

/** An end of the line this close to the target is the target. */
const AT_TARGET_M = 100;

/** Where the tour goes, along the way found. */
function courseOf(
  { way, placement }: { way: readonly Vertex[]; placement: Placement },
  { externalId, targetName, stated, places, kindOf }: CourseOptions & { places: NamedPlaces },
): Course {
  const vertices = placement.reversed ? way.toReversed() : way;
  const [first, last, top] = [vertices[0], vertices[vertices.length - 1], vertices[placement.targetIndex]];
  if (!first || !last || !top) {
    throw new Error(`Route ${externalId} has an empty line`);
  }
  const line = vertices.map(([east, north, elevationM]) => ({ ...lv95ToLonLat([east, north]), elevationM }));
  const reached = { ...placeOf(`${externalId}-target`, targetName, top), elevationM: stated.targetM };
  // None when the line doesn't reach the target: where it is isn't known.
  const target: ImportedPoint[] = placement.reachesTarget ? [{ ...reached, kind: kindOf(reached) }] : [];
  const roundTrip = isRoundTrip(placement);
  // The data doesn't name the ends. A tour up to a hut ends at its target, a descent starts there.
  const endAt = (id: string, name: string, vertex: Vertex): ImportedEnd =>
    !roundTrip && placement.reachesTarget && distance(vertex, top) <= AT_TARGET_M
      ? reached
      : namedEnd(placeOf(`${externalId}-${id}`, name, vertex), places);
  const start = endAt("start", "Start", first);
  const accessPoints = placement.shape === "through" ? distinctEnds([start, endAt("end", "Ziel", last)]) : [start];
  const targetKm = alongKm(line)[placement.targetIndex] ?? 0;
  const inOrder = [
    ...target.map((point) => ({ km: targetKm, point })),
    ...waypointsAlong(line, [...accessPoints, ...target], places),
  ].toSorted((a, b) => a.km - b.km);
  const points = inOrder.map(({ point }) => point);
  const highest = Math.max(...elevationsOf(way));
  return {
    routeType: roundTrip ? "round-trip" : "traverse",
    // As much up as down: the line doesn't tell the direction.
    oneWay: !roundTrip && stated.ascentM !== stated.descentM,
    accessPoints,
    points,
    waypointOrder: {
      externalIds: [...new Set([start, ...points, ...accessPoints.slice(1)].map((waypoint) => waypoint.externalId))],
      method: "line",
    },
    line,
    highestPointM: placement.reachesTarget && highest <= stated.targetM + MAX_ABOVE_TARGET_M ? stated.targetM : highest,
  };
}

/** Only the target: where the line passes the place of its name, else where it is closest to its elevation. */
function targetOnly(
  vertices: readonly Vertex[],
  elevations: readonly (number | null)[],
  { externalId, targetName, stated, places, kindOf }: CourseOptions & { places: NamedPlaces },
): Course {
  const { targetM, ascentM, descentM } = stated;
  const [named] = vertices
    .flatMap((vertex) => {
      const km = kmToNamed({ name: targetName, position: lv95ToLonLat([vertex[0], vertex[1]]) }, places);
      return km === null ? [] : [{ vertex, km }];
    })
    .toSorted((a, b) => a.km - b.km);
  const at =
    named?.vertex ??
    vertices[
      closestTo(
        elevations.map((elevationM) => elevationM ?? -Infinity),
        targetM,
      )
    ];
  if (!at) {
    throw new Error(`Route ${externalId} has an empty line`);
  }
  const target = { ...placeOf(`${externalId}-target`, targetName, at), elevationM: targetM };
  const roundTrip = ascentM !== null && (descentM === null || descentM === ascentM);
  return {
    routeType: roundTrip ? "round-trip" : "traverse",
    oneWay: !roundTrip,
    accessPoints: [],
    points: [{ ...target, kind: kindOf(target) }],
    waypointOrder: null,
    line: null,
    highestPointM: targetM,
  };
}

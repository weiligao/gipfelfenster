import { z } from "zod";
import { lonLatToLv95, lv95ToLonLat } from "../../geo";
import { sacSkiGrade, sacSnowshoeGrade, type Grade } from "../../grades";
import type { ImportedEnd, ImportedLeg, ImportedPlace } from "../../tours/imported";
import { alongKm } from "../../tours/line";
import { namedEnd, namedTarget, targetKind, UNNAMED, waypointsAlong, type NamedPlaces } from "../../tours/named-places";
import { isSacHut, SAC_PAGES, sacTarget } from "../../tours/sac";
import { TOUR_SOURCES } from "../../tours/sources";
import { otherTitles } from "../../tours/titles";
import type { TourActivity } from "../../tours/tour";
import { distanceM, readParts, type Vertex } from "../geopackage";
import { findEnds, LOOP_GAP_M, type End } from "./ends";
import { waysThrough } from "./ways";

/**
 * Maps the ski and snowshoe routes of swisstopo's maps, made with the SAC, to tours: two
 * files with a table of the same columns each. Only routes with a page in the SAC's route portal are
 * read; the others have neither name nor grade.
 */

export const SWISSTOPO_FILES = {
  ski: { table: "ski_routes_2056", activity: "skitouring", grade: sacSkiGrade, hasDescentTime: false },
  snowshoe: {
    table: "snowshoe_routes_2056",
    activity: "snowshoeing",
    grade: sacSnowshoeGrade,
    hasDescentTime: true,
  },
} as const satisfies Record<
  string,
  { table: string; activity: TourActivity; grade: (original: string) => Grade | null; hasDescentTime: boolean }
>;

export type SwisstopoFile = keyof typeof SWISSTOPO_FILES;

const rowSchema = z.object({
  /** The route's number in the SAC's route portal. */
  sacid: z.number().int(),
  /** In one of the languages; the others are empty without a translation. */
  name: z.string(),
  name_de: z.string().nullable(),
  name_fr: z.string().nullable(),
  name_it: z.string().nullable(),
  name_en: z.string().nullable(),
  target_name: z.string(),
  target_altitude: z.number(),
  ascent_altitude: z.number().nullable(),
  descent_altitude: z.number().nullable(),
  /** In minutes, as in the labels beside them ("04:00 h"). The table of the ski routes has no descent time. */
  ascent_time: z.number().int().positive().nullable(),
  descent_time: z.number().int().positive().nullable(),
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
/** How far the line may be from the target's elevation and still reach it. */
const MAX_OFF_TARGET_M = 100;
/** An end of the line this near it is the target, even if a place on the way is nearer: «Lacs de Fenêtre». */
const MAX_OFF_END_M = 5;
/** A loop's ends are this close for its length: some lines show only the last few hundred meters. */
const LOOP_GAP_SHARE = 0.25;
/** Ways that miss the tour's start and end by about as much fit alike. */
const SAME_FIT_M = 100;

/** A route with the number of its target and the elevations of its line, NaN where one is missing. */
interface Route extends SwisstopoRoute {
  target: number;
}

/**
 * The tours of routes; `elevations` are those of all their parts' vertices in turn, null outside the
 * elevation model. All together, as routes to the same target show where it is.
 */
export function mapRoutes(
  routes: readonly SwisstopoRoute[],
  elevations: readonly (number | null)[],
  places: NamedPlaces,
  asOf: string,
): MappedRoute[] {
  let i = 0;
  const raised = routes.map((route): Route => {
    const parts = route.parts.map((part) =>
      part.map(([east, north]): Vertex => [east, north, elevations[i++] ?? Number.NaN]),
    );
    return { ...route, target: sacTarget(route.row.url_sac_de) ?? 0, parts };
  });
  const byTarget = Map.groupBy(raised, ({ target }) => target);
  const targets = new Map([...byTarget].map(([target, group]) => [target, targetOf(group, places)]));
  return raised.map((route) => mapRoute(route, targets.get(route.target) ?? null, places, asOf));
}

/** Its name is swisstopo's, or the SAC's where the official place isn't found. */
interface Target {
  at: Vertex;
  name: string;
}

/**
 * Where the target of these routes is: the official place with its name and elevation next to one of them,
 * else where one of them is as high. Null when none is.
 */
function targetOf(routes: readonly Route[], places: NamedPlaces): Target | null {
  for (const { row, parts } of routes) {
    const line = parts.flat().map(([east, north]) => lv95ToLonLat([east, north]));
    const official = namedTarget({ name: row.target_name, elevationM: row.target_altitude }, line, places);
    if (official) {
      const [east, north] = lonLatToLv95(official.position);
      return { at: [east, north, row.target_altitude], name: official.name };
    }
  }
  const [closest] = routes
    .flatMap(({ row: { target_altitude: targetM, target_name: name }, target, parts }) => {
      const vertices = parts.flat().filter(hasElevation);
      // Its highest place, or for a hut one of its ends, if about as high; else an end or any other place as high.
      const highest = highestOf(vertices);
      const ends = new Set(parts.flatMap((part) => [part[0], part.at(-1)]));
      return vertices.map((at) => {
        const offM = Math.abs(at[2] - targetM);
        const isLikely = isSacHut(target) ? ends.has(at) : at === highest;
        return { at, name, targetM, offM, isLikely, isEnd: ends.has(at) && offM <= MAX_OFF_END_M };
      });
    })
    .filter(({ offM }) => offM <= MAX_OFF_TARGET_M)
    .toSorted(
      (a, b) => Number(b.isLikely) - Number(a.isLikely) || Number(b.isEnd) - Number(a.isEnd) || a.offM - b.offM,
    );
  return closest ? { at: [closest.at[0], closest.at[1], closest.targetM], name: closest.name } : null;
}

const hasElevation = ([, , elevationM]: Vertex) => !Number.isNaN(elevationM);

const highestOf = (vertices: readonly Vertex[]): Vertex | undefined =>
  vertices.reduce<Vertex | undefined>((a, b) => (a && a[2] >= b[2] ? a : b), undefined);

const nearestTo = (place: Vertex, vertices: readonly Vertex[]) =>
  vertices.reduce(
    (best, vertex, index) => {
      const awayM = distanceM(vertex, place);
      return awayM < best.awayM ? { index, awayM } : best;
    },
    { index: 0, awayM: Infinity },
  );

function isLoop(way: readonly Vertex[]): boolean {
  const [first, last] = [way[0], way.at(-1)];
  const lengthM = way.reduce((sum, vertex, i) => sum + distanceM(way[i - 1] ?? vertex, vertex), 0);
  return first && last ? distanceM(first, last) <= Math.min(LOOP_GAP_M, LOOP_GAP_SHARE * lengthM) : false;
}

function mapRoute(route: Route, target: Target | null, places: NamedPlaces, asOf: string): MappedRoute {
  const { file, row } = route;
  const { activity, grade } = SWISSTOPO_FILES[file];
  const name = titleOf(row);
  const titleWith = (route: string | null) => route && `${row.target_name}: ${route}`;
  const lang = LANGUAGES.find((each) => row[`name_${each}`] === name) ?? "en";
  const parsed = grade(row.difficulty_de);
  return {
    attributes: row,
    leg: {
      source: "swisstopo",
      record: { kind: `${file}-route`, externalId: `${file}-${row.sacid}` },
      activity,
      title: `${row.target_name}: ${name}`,
      lang,
      titles: otherTitles(
        {
          de: titleWith(row.name_de),
          fr: titleWith(row.name_fr),
          it: titleWith(row.name_it),
          en: titleWith(row.name_en),
        },
        lang,
      ),
      url: row.url_sac_de,
      ...courseOf(route, target, places),
      ascentM: row.ascent_altitude,
      descentM: row.descent_altitude,
      stated: { ascentMin: row.ascent_time, descentMin: row.descent_time },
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

const titleOf = (row: SwisstopoRoute["row"]) => row.name_de ?? row.name;

type Course = Pick<
  ImportedLeg,
  "routeType" | "oneWay" | "accessPoints" | "points" | "waypointOrder" | "line" | "highestPointM"
>;

/** Where the tour goes. Where the line has a gap or no elevations, only the target is known. */
function courseOf({ file, row, target: number, parts }: Route, found: Target | null, places: NamedPlaces): Course {
  const { target_altitude: targetM, ascent_altitude: ascentM, descent_altitude: descentM } = row;
  const isHut = isSacHut(number);
  const externalId = `${file}-${row.sacid}`;
  const target = found?.at ?? null;
  const reached = found && placeOf(`${externalId}-target`, found.name, found.at);
  const points = reached
    ? [{ ...reached, kind: isHut ? ("hut" as const) : targetKind({ ...reached, elevationM: targetM }, places) }]
    : [];

  const vertices = parts.flat();
  const highest = highestOf(vertices);
  // Where the target is unknown, the tour still goes up to the line's highest place.
  const goal = target ?? highest;
  const goalOnLine = goal && vertices[nearestTo(goal, vertices).index];
  const ways = goalOnLine && vertices.every(hasElevation) ? waysThrough(parts, goalOnLine) : [];
  const isBackStated = ascentM !== null && (descentM === null || descentM === ascentM);
  if (!highest || !goal || ways.length === 0) {
    return {
      routeType: isBackStated ? "round-trip" : "traverse",
      oneWay: !isBackStated,
      accessPoints: [],
      points,
      waypointOrder: null,
      line: null,
      highestPointM: targetM,
    };
  }

  const highestPointM = target && highest[2] <= targetM + MAX_ABOVE_TARGET_M ? targetM : highest[2];
  const { start, end } = findEnds(
    { title: titleOf(row), ascentM, descentM, isHut },
    {
      ends: ways.flatMap((way) => [way[0], way.at(-1)]).filter((at) => at !== undefined),
      isLoop: ways.some(isLoop),
      topM: highestPointM,
    },
    goal,
    places,
  );
  const way = wayBetween(ways, start, end, goal);
  const line = way.map(([east, north, elevationM]) => ({ ...lv95ToLonLat([east, north]), elevationM }));

  // The data doesn't name the ends of the line.
  const accessPoint = (id: string, name: string, end: End): ImportedEnd => {
    if (end.is === "named") {
      return { ...placeOf(`${externalId}-${id}`, end.place.name, end.at), placeKind: end.place.kind };
    }
    return end.is === "target" && reached ? reached : namedEnd(placeOf(`${externalId}-${id}`, name, end.at), places);
  };
  const from = start && accessPoint("start", UNNAMED.start, start);
  const to = end && end !== start ? accessPoint("end", UNNAMED.end, end) : null;
  const accessPoints = from ? [from, ...(to ? [to] : [])] : [];
  const targetKm = alongKm(line)[nearestTo(goal, way).index] ?? 0;
  const inOrder = [
    ...points.map((point) => ({ km: targetKm, point })),
    ...waypointsAlong(line, [...accessPoints, ...points], places),
  ].toSorted((a, b) => a.km - b.km);
  const onTheWay = inOrder.map(({ point }) => point);
  const isBack = start ? start === end : isBackStated;
  return {
    routeType: isBack ? "round-trip" : "traverse",
    // As much up as down: it goes either way.
    oneWay: !isBack && ascentM !== descentM,
    accessPoints,
    points: onTheWay,
    waypointOrder: from && {
      externalIds: [...new Set([from, ...onTheWay, ...(to ? [to] : [])].map((waypoint) => waypoint.externalId))],
      method: "line",
    },
    line,
    highestPointM,
  };
}

const placeOf = (externalId: string, name: string, [east, north, elevationM]: Vertex): ImportedPlace => ({
  externalId,
  name,
  elevationM,
  position: lv95ToLonLat([east, north]),
});

/**
 * The way along the line that runs from the start to the end, or to the target where the way back isn't
 * drawn; the longest of those that do, which has most of what is drawn. A loop begins at the start.
 */
function wayBetween(ways: readonly Vertex[][], start: End | null, end: End | null, goal: Vertex): readonly Vertex[] {
  const fits = ways
    .flatMap((way) => [way, way.toReversed()])
    .map((way) => {
      const [first, last] = [way[0] ?? goal, way.at(-1) ?? goal];
      const toEnd = end ? distanceM(last, end.at) : Infinity;
      const toGoal = !end || end === start ? distanceM(last, goal) : Infinity;
      return { way, offM: (start ? distanceM(first, start.at) : 0) + Math.min(toEnd, toGoal) };
    });
  const leastM = Math.min(...fits.map(({ offM }) => offM));
  const [best] = fits
    .filter(({ offM }) => offM <= leastM + SAME_FIT_M)
    .toSorted((a, b) => b.way.length - a.way.length || a.offM - b.offM);
  const way = best?.way ?? [];
  const from = start && isLoop(way) ? nearestTo(start.at, way) : null;
  return from && from.awayM <= LOOP_GAP_M ? [...way.slice(from.index), ...way.slice(0, from.index + 1)] : way;
}

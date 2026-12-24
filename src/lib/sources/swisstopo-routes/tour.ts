import { z } from "zod";
import { lv95ToLonLat } from "../../geo";
import { sacSkiGrade, sacSnowshoeGrade, type Grade } from "../../grades";
import type { ImportedLeg, ImportedPlace, ImportedPoint } from "../../tours/imported";
import { TOUR_SOURCES } from "../../tours/sources";
import type { TourActivity } from "../../tours/tour";
import { alongKm } from "../../tours/line";
import { readParts, type Vertex } from "../geopackage";
import { placeTarget } from "./placement";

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

/** The page of every route starts with this, then "<target>/skitouren/<route>" or "…/schneeschuhtouren/…". */
const PAGES = "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/";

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
  url_sac_de: z.string().startsWith(PAGES),
  geom: z.instanceof(Uint8Array),
});

export interface SwisstopoRoute {
  file: SwisstopoFile;
  row: Omit<z.infer<typeof rowSchema>, "geom">;
  /** Its line in LV95 with a vertex at least every `STEP_M`; null when it branches or has gaps. */
  line: Vertex[] | null;
}

/** As the elevation model's grid. */
const STEP_M = 25;

/** The table's rows. Throws when one isn't as expected: the data's format has changed. */
export function parseRoutes(file: SwisstopoFile, rows: readonly unknown[]): SwisstopoRoute[] {
  return rows.map((raw) => {
    const { geom, ...row } = rowSchema.parse(raw);
    const [line, ...others] = readParts(geom);
    return { file, row, line: line && others.length === 0 ? densify(line) : null };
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

export type LeftOut = "branched-line" | "no-elevation";

export type MappedRoute =
  { ok: true; attributes: Record<string, unknown>; leg: ImportedLeg } | { ok: false; reason: LeftOut };

const LANGUAGES = ["de", "fr", "it"] as const;

/** A tour past its target that ends this close to its start is a loop. */
const MAX_LOOP_GAP_M = 200;
/** How far above the target the line may seem to go: the elevation model's error. */
const MAX_ABOVE_TARGET_M = 40;

/** The tour of a route; `elevations` are those of its line's vertices, null outside the elevation model. */
export function mapRoute(
  { file, row, line }: SwisstopoRoute,
  elevations: readonly (number | null)[],
  asOf: string,
): MappedRoute {
  if (!line) {
    return { ok: false, reason: "branched-line" };
  }
  const known = elevations.filter((elevationM) => elevationM !== null);
  if (known.length < line.length) {
    return { ok: false, reason: "no-elevation" };
  }
  const targetM = row.target_altitude;
  const placement = placeTarget(known, { targetM, ascentM: row.ascent_altitude, descentM: row.descent_altitude });
  const drawn = line.map(([east, north], i) => ({ east, north, elevationM: known[i] ?? null }));
  const way = placement.reversed ? drawn.toReversed() : drawn;
  const [first, last, top] = [way[0], way[way.length - 1], way[placement.targetIndex]];
  if (!first || !last || !top) {
    throw new Error(`Route ${row.sacid} has an empty line`);
  }

  const { activity, grade } = SWISSTOPO_FILES[file];
  const externalId = `${file}-${row.sacid}`;
  const place = (id: string, name: string, { east, north, elevationM }: typeof first): ImportedPlace => ({
    externalId: `${externalId}-${id}`,
    name,
    elevationM,
    position: lv95ToLonLat([east, north]),
  });
  // The data doesn't name the ends.
  const start = place("start", "Start", first);
  const end = place("end", "Ziel", last);
  const path = way.map(({ east, north, elevationM }) => ({ ...lv95ToLonLat([east, north]), elevationM }));
  const target: ImportedPoint = placement.reachesTarget
    ? { ...place("target", row.target_name, top), elevationM: targetM, kind: targetKind(row.target_name) }
    : {
        // Not the target: the line's highest place, named by its kilometer as other high points.
        ...place("high-1", String(Math.round(alongKm(path)[placement.targetIndex] ?? 0)), top),
        kind: "high-point",
      };
  const outAndBack = placement.shape === "out-and-back";
  const roundTrip = outAndBack || Math.hypot(last.east - first.east, last.north - first.north) <= MAX_LOOP_GAP_M;
  const highest = Math.max(...known);
  const climb: Pick<ImportedLeg, "ascentM" | "descentM" | "climbMethod"> = placement.fits
    ? {
        ascentM: row.ascent_altitude,
        // Out and back, some routes state only what goes down on the way up.
        descentM:
          outAndBack && (row.descent_altitude ?? 0) < (row.ascent_altitude ?? 0) / 2 ? null : row.descent_altitude,
        climbMethod: "stated",
      }
    : { ascentM: placement.ascentM, descentM: placement.descentM, climbMethod: "calculated" };
  const parsed = grade(row.difficulty_de);
  const name = row.name_de ?? row.name;
  return {
    ok: true,
    attributes: row,
    leg: {
      source: "swisstopo",
      record: { kind: `${file}-route`, externalId },
      activity,
      title: `${row.target_name}: ${name}`,
      lang: LANGUAGES.find((lang) => row[`name_${lang}`] === name) ?? "en",
      url: row.url_sac_de,
      routeType: roundTrip ? "round-trip" : "traverse",
      oneWay: !roundTrip && placement.directed,
      accessPoints: roundTrip ? [start] : [start, end],
      points: [target],
      waypointOrder: {
        externalIds: [start, target, ...(roundTrip ? [] : [end])].map((waypoint) => waypoint.externalId),
        method: "line",
      },
      line: path,
      ...climb,
      highestPointM: placement.reachesTarget && highest <= targetM + MAX_ABOVE_TARGET_M ? targetM : highest,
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

const HUT = /hütte|cabane|capanna|c(ha)?mona|chamanna|biwak|bivacco|bivouac|refuge|rifugio|\b(SAC|CAS)$/i;
const PASS =
  /(pass|joch|furgg?[aeiu]?|lücke|sattel|limi)\b|^(col|colle|passo|pass|pas|bocchetta|bocca|fuorcla|furcla|fenêtre)\b/i;

/** What a target is: the data doesn't say, so it is read from the name. */
function targetKind(name: string): "hut" | "pass" | "summit" {
  // "Schafberg (Jochpass)" is near the pass, not on it; "Tüfelsjoch / Diavel" has two names.
  const [main = name] = name.split(/ [(/]/);
  if (HUT.test(main)) {
    return "hut";
  }
  return PASS.test(main) ? "pass" : "summit";
}

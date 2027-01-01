import { z } from "zod";
import { barrierFreeGrade, cyclingGrade, mountainbikelandGrade, wanderlandGrade, type Grade } from "../../grades";
import type { Locale } from "../../i18n";
import type { ImportedLeg, StatedValues } from "../../tours/imported";
import type { NamedPlaces } from "../../tours/named-places";
import { signpostedCourse } from "../../tours/signposted-course";
import { TOUR_SOURCES } from "../../tours/sources";
import { UNKNOWN_LANGUAGE } from "../../tours/titles";
import type { TourActivity } from "../../tours/tour";
import { readLine } from "../geopackage";
import { readSurfaces, surfaceOf, type Surfaces } from "./surface";

/**
 * Maps ASTRA's signposted routes, as on SchweizMobil, to tours: "Mountainbikeland Schweiz",
 * "Wanderland Schweiz" and "Veloland Schweiz", three files with the same tables. One tour per row of the table `Etappe`, which
 * has the stages of the long routes and, as stage 0, the routes done in one go. Rows whose route
 * isn't in the table `Route` are short feeders to a station or lift, not tours, and are left out.
 */

const level = z.enum(["easy", "medium", "difficult"]);

const routeSchema = z.object({
  NrR: z.string(),
  NameR: z.string(),
  /** `handicap`: a barrier-free trail, only in Wanderland. */
  Typ_TR: z.enum(["national", "regional", "local", "handicap"]),
  Richtung: z.enum(["beide", "nur in Richtung Start - Ziel"]),
});

/** `Hinweg` and `Rückweg`: a stage with another way back has a row for each. */
const stageSchema = z.object({
  NrR: z.string(),
  NrEtappe: z.number().int(),
  Abwicklung: z.enum(["Hinweg", "Rückweg", "Identischer Hin- und Rückweg"]),
  /** Ascent and descent in meters, and the names of its ends: all as ridden out, also for a `Rückweg`. */
  HoeheAufE: z.number(),
  HoeheAbE: z.number(),
  /** The length in whole kilometers. */
  DistanzE: z.number().positive(),
  /**
   * Walking times in hours, from the start to the end and in the other direction: 0 where the way back is another one, and
   * none in Mountainbikeland and Veloland. As walked out too, so a `Rückweg` has the times and length of its `Hinweg`.
   */
  ZeitStZiE: z.number().nonnegative().nullable(),
  ZeitZiStE: z.number().nonnegative().nullable(),
  NameS: z.string(),
  NameZ: z.string(),
  /** How hard it is to ride or walk: none in Veloland. */
  TechnikE: level.nullable(),
  /** The fitness it takes, by length and ascent. */
  KonditionE: level.nullable(),
  /** The line, as ridden: a `Rückweg` starts at the stage's end. */
  geom: z.instanceof(Uint8Array),
});

type Level = z.infer<typeof level>;

/** What differs between the files. */
export const ASTRA_SOURCES = {
  mountainbikeland: {
    activity: "mountain_biking",
    page: "https://schweizmobil.ch/de/mountainbikeland",
    level: "TechnikE",
    grade: mountainbikelandGrade,
  },
  wanderland: {
    activity: "hiking",
    page: "https://schweizmobil.ch/de/wanderland",
    level: "TechnikE",
    // A barrier-free trail's level rates how hard it is in a wheelchair, not the hike.
    grade: (level, barrierFree) => (barrierFree ? barrierFreeGrade(level) : wanderlandGrade(level)),
  },
  veloland: {
    activity: "cycling",
    page: "https://schweizmobil.ch/de/veloland",
    level: "KonditionE",
    grade: cyclingGrade,
  },
} as const satisfies Record<
  string,
  {
    activity: TourActivity;
    page: string;
    /** The column its grade comes from. */
    level: "TechnikE" | "KonditionE";
    grade: (level: Level, barrierFree: boolean) => Grade;
  }
>;

export type AstraSource = keyof typeof ASTRA_SOURCES;

export interface MappedStage {
  /** Its attributes as the source gives them, without the line. */
  attributes: Record<string, unknown>;
  leg: ImportedLeg;
}

/** The rows of a file's tables: `Route`, `Etappe` and `Weg`. */
export interface AstraRows {
  routes: readonly unknown[];
  stages: readonly unknown[];
  ways: readonly unknown[];
}

/** The tours of the tables' rows. Throws when a row isn't as expected: the data's format has changed. */
export function mapStages(
  source: AstraSource,
  { routes, stages, ways }: AstraRows,
  places: NamedPlaces,
  asOf: string,
): MappedStage[] {
  // A route with another way back has a row per direction, with the same name and rule.
  const routeOf = new Map(routes.map((row) => routeSchema.parse(row)).map((route) => [route.NrR, route]));
  /** The stages of each route, to tell a route with one from those with several. */
  const parsed = stages.map((row) => stageSchema.parse(row));
  const numbers = new Map<string, Set<number>>();
  /** The rows of each route: more than its stages when one goes back another way. */
  const rows = new Map<string, number>();
  for (const { NrR, NrEtappe } of parsed) {
    numbers.set(NrR, (numbers.get(NrR) ?? new Set()).add(NrEtappe));
    rows.set(NrR, (rows.get(NrR) ?? 0) + 1);
  }
  const surfaces = readSurfaces(ways, source === "mountainbikeland");
  const partOf = (NrR: string): RoutePart => {
    if ((numbers.get(NrR)?.size ?? 0) > 1) {
      return "stage";
    }
    return (rows.get(NrR) ?? 0) > 1 ? "direction" : "whole";
  };
  return parsed.flatMap((stage) => {
    const route = routeOf.get(stage.NrR);
    return route ? [mapStage(source, route, stage, partOf(stage.NrR), surfaces, places, asOf)] : [];
  });
}

/** What a row is of its route: one of several stages, one of two directions with a way each, or all of it. */
type RoutePart = "stage" | "direction" | "whole";

/** Our word: the source has only the number, and one name per route and place. */
const STAGE_WORDS: Record<Locale, string> = { de: "Etappe", fr: "étape", it: "tappa", en: "stage" };

function titleOf(name: string, part: RoutePart, stage: number, from: string, to: string, locale: Locale): string {
  if (part === "stage") {
    return `${name}, ${STAGE_WORDS[locale]} ${stage}: ${from} – ${to}`;
  }
  return part === "direction" && from !== to ? `${name}: ${from} – ${to}` : name;
}

/** What the source states of a stage; nothing of another way back, as its row repeats the way out's. */
function statedOf(stage: z.infer<typeof stageSchema>, oneWay: boolean): Partial<StatedValues> {
  if (stage.Abwicklung === "Rückweg") {
    return {};
  }
  const minutes = (hours: number | null) => (hours ? Math.round(hours * 60) : null);
  return {
    walkingMin: minutes(stage.ZeitStZiE),
    walkingBackMin: oneWay ? null : minutes(stage.ZeitZiStE),
    distanceKm: stage.DistanzE,
  };
}

function mapStage(
  source: AstraSource,
  route: z.infer<typeof routeSchema>,
  stage: z.infer<typeof stageSchema>,
  part: RoutePart,
  surfaces: Surfaces,
  places: NamedPlaces,
  asOf: string,
): MappedStage {
  const { activity, page, level, grade } = ASTRA_SOURCES[source];
  const { geom, ...attributes } = stage;
  const line = readLine(geom);
  const back = stage.Abwicklung === "Rückweg";
  const [from, to] = back ? [stage.NameZ, stage.NameS] : [stage.NameS, stage.NameZ];
  const out = stage.Abwicklung === "Hinweg" ? "out" : "both";
  const externalId = `${stage.NrR}-${stage.NrEtappe}-${back ? "back" : out}`;
  const graded = stage[level];
  if (graded === null) {
    throw new Error(`Stage ${externalId} of ${source} has no ${level}`);
  }
  const url = `${page}/route-${stage.NrR}${stage.NrEtappe > 0 ? `/etappe-${stage.NrEtappe}` : ""}`;
  const titleIn = (locale: Locale) => titleOf(route.NameR, part, stage.NrEtappe, from, to, locale);
  const oneWay = stage.Abwicklung !== "Identischer Hin- und Rückweg" || route.Richtung !== "beide";
  return {
    attributes: { ...attributes, NameR: route.NameR, Typ_TR: route.Typ_TR, Richtung: route.Richtung },
    leg: {
      source,
      record: { kind: "stage", externalId },
      activity,
      title: titleIn("de"),
      lang: UNKNOWN_LANGUAGE,
      titles: part === "stage" ? { fr: titleIn("fr"), it: titleIn("it"), en: titleIn("en") } : null,
      url,
      oneWay,
      ...signpostedCourse(externalId, { line, from, to }, places),
      ascentM: back ? stage.HoeheAbE : stage.HoeheAufE,
      descentM: back ? stage.HoeheAufE : stage.HoeheAbE,
      highestPointM: Math.max(...line.map((vertex) => vertex.elevationM ?? -Infinity)),
      stated: statedOf(stage, oneWay),
      surface: surfaceOf(geom, surfaces),
      aspects: [],
      grade: {
        value: grade(graded, route.Typ_TR === "handicap"),
        source: { name: TOUR_SOURCES[source].name, url },
        license: TOUR_SOURCES[source].license,
        asOf,
        method: "parsed",
      },
    },
  };
}

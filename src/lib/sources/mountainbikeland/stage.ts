import { z } from "zod";
import { distanceKm } from "../../geo";
import { mountainbikelandGrade } from "../../grades";
import { highPoints } from "../../tours/high-points";
import type { ImportedLeg, ImportedPlace, ImportedPoint } from "../../tours/imported";
import { TOUR_SOURCES } from "../../tours/sources";
import { readLine } from "./geometry";

/**
 * Maps ASTRA's "Mountainbikeland Schweiz" (the signposted mountain bike routes, as on
 * SchweizMobil) to tours: one per row of its table `Etappe`, which has the stages of the long
 * routes and, as stage 0, the routes ridden in one go. Rows whose route isn't in the table `Route`
 * are short feeders to a station or lift, not tours, and are left out.
 */

const technique = z.enum(["easy", "medium", "difficult"]);

const routeSchema = z.object({
  NrR: z.string(),
  NameR: z.string(),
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
  NameS: z.string(),
  NameZ: z.string(),
  TechnikE: technique,
  /** The line, as ridden: a `Rückweg` starts at the stage's end. */
  geom: z.instanceof(Uint8Array),
});

/** A loop's ends lie together, or up to 840 m apart in the same village; a traverse's at least 1 km. */
const MAX_LOOP_GAP_KM = 1;

export interface MappedStage {
  /** Its attributes as the source gives them, without the line. */
  attributes: Record<string, unknown>;
  leg: ImportedLeg;
}

/** The tours of the tables' rows. Throws when a row isn't as expected: the data's format has changed. */
export function mapStages(routes: readonly unknown[], stages: readonly unknown[], asOf: string): MappedStage[] {
  // A route with another way back has a row per direction, with the same name and rule.
  const routeOf = new Map(routes.map((row) => routeSchema.parse(row)).map((route) => [route.NrR, route]));
  /** The stages of each route, to tell a route with one from those with several. */
  const parsed = stages.map((row) => stageSchema.parse(row));
  const numbers = new Map<string, Set<number>>();
  for (const { NrR, NrEtappe } of parsed) {
    numbers.set(NrR, (numbers.get(NrR) ?? new Set()).add(NrEtappe));
  }
  return parsed.flatMap((stage) => {
    const route = routeOf.get(stage.NrR);
    return route ? [mapStage(route, stage, (numbers.get(stage.NrR)?.size ?? 0) > 1, asOf)] : [];
  });
}

function mapStage(
  route: z.infer<typeof routeSchema>,
  stage: z.infer<typeof stageSchema>,
  severalStages: boolean,
  asOf: string,
): MappedStage {
  const { geom, ...attributes } = stage;
  const line = readLine(geom);
  const [first, last] = [line[0], line[line.length - 1]];
  if (!first || !last) {
    throw new Error(`Stage ${stage.NrR}/${stage.NrEtappe} has an empty line`);
  }
  const back = stage.Abwicklung === "Rückweg";
  const [from, to] = back ? [stage.NameZ, stage.NameS] : [stage.NameS, stage.NameZ];
  const out = stage.Abwicklung === "Hinweg" ? "out" : "both";
  const externalId = `${stage.NrR}-${stage.NrEtappe}-${back ? "back" : out}`;
  const url = `https://schweizmobil.ch/de/mountainbikeland/route-${stage.NrR}${
    stage.NrEtappe > 0 ? `/etappe-${stage.NrEtappe}` : ""
  }`;
  const place = (id: string, name: string, { lon, lat, elevationM }: (typeof line)[number]): ImportedPlace => ({
    externalId: `${externalId}-${id}`,
    name,
    elevationM,
    position: { lon, lat },
  });
  const loop = distanceKm(first, last) < MAX_LOOP_GAP_KM;
  const start = place("start", from, first);
  const end = place("end", to, last);
  const points = highPoints(line).map(({ km, position, elevationM }, i): ImportedPoint => ({
    externalId: `${externalId}-high-${i + 1}`,
    kind: "high-point",
    name: String(km),
    elevationM,
    position,
  }));
  const accessPoints = loop ? [start] : [start, end];
  return {
    attributes: { ...attributes, NameR: route.NameR, Richtung: route.Richtung },
    leg: {
      source: "mountainbikeland",
      record: { kind: "stage", externalId },
      activity: "mountain_biking",
      title: severalStages ? `${route.NameR}, Etappe ${stage.NrEtappe}: ${from} – ${to}` : route.NameR,
      lang: "de",
      url,
      routeType: loop ? "round-trip" : "traverse",
      oneWay: stage.Abwicklung !== "Identischer Hin- und Rückweg" || route.Richtung !== "beide",
      accessPoints,
      points,
      waypointOrder: {
        externalIds: [start, ...points, ...(loop ? [] : [end])].map((waypoint) => waypoint.externalId),
        method: "line",
      },
      line,
      ascentM: back ? stage.HoeheAbE : stage.HoeheAufE,
      descentM: back ? stage.HoeheAufE : stage.HoeheAbE,
      highestPointM: Math.max(...line.map((vertex) => vertex.elevationM ?? -Infinity)),
      horizontalKm: null,
      aspects: [],
      grade: {
        value: mountainbikelandGrade(stage.TechnikE),
        source: { name: TOUR_SOURCES.mountainbikeland.name, url },
        license: TOUR_SOURCES.mountainbikeland.license,
        asOf,
        method: "parsed",
      },
    },
  };
}

import { distanceKm } from "../geo";
import type { Tour } from "./loaded";
import { connections, samePlace, type Connection, type Place } from "./stages";
import { isClimb } from "./tour";
import { knownTarget } from "./variants";

/**
 * A tour put together from stages, one after another, on one or several days. The visitor chooses them, and the
 * URL holds them. Which way a stage is done follows from the ones beside it: a tour to a hut and back is only its way
 * up when the next stage starts at the hut.
 */

export interface StageRef {
  id: number;
  /** Whether a night is between the stage before and this one; never at the first. */
  night: boolean;
}

/** More days than there is a forecast for, and few enough for one request. */
export const MAX_STAGES = 10;

/** The stages as the URL has them: "12_34-56" is 12, a night, then 34 and 56 on one day. Null when it isn't that. */
export function parseStages(text: string): StageRef[] | null {
  if (!/^\d{1,10}([_-]\d{1,10}){0,9}$/.test(text)) {
    return null;
  }
  return [...text.matchAll(/([_-]?)(\d+)/g)].map(([, separator, id]) => ({ id: Number(id), night: separator === "_" }));
}

export function stagesParam(stages: readonly StageRef[]): string {
  const separator = (night: boolean) => (night ? "_" : "-");
  return stages.map(({ id, night }, i) => `${i === 0 ? "" : separator(night)}${id}`).join("");
}

/** With another stage at one end, and a night beside it or not. */
export function withStage(
  stages: readonly StageRef[],
  id: number,
  side: "before" | "after",
  night: boolean,
): StageRef[] {
  return side === "after"
    ? [...stages, { id, night }]
    : [{ id, night: false }, ...stages.map((stage, i) => (i === 0 ? { ...stage, night } : stage))];
}

/** The day of each stage, counted from 0. */
export function stageDays(stages: readonly StageRef[]): number[] {
  let day = 0;
  return stages.map(({ night }, i) => (i > 0 && night ? ++day : day));
}

/** The tours of `refs` in order, each with its day counted from 0; those not in `tours` are left out. */
export function chosenStages(
  refs: readonly StageRef[],
  tours: readonly Tour[],
): { tour: Tour; ref: StageRef; day: number }[] {
  const days = stageDays(refs);
  return refs.flatMap((ref, i) => {
    // An entry can have been listed under its own ID when the link was made.
    const tour = tours.find(({ id, alsoAt }) => id === ref.id || alsoAt.some((other) => other.id === ref.id));
    return tour ? [{ tour, ref: { ...ref, id: tour.id }, day: days[i] ?? 0 }] : [];
  });
}

/** How a stage is done: all of it, only the way to its target or down from there, or against the direction it is described in. */
export type StageWay = "whole" | "up" | "down" | "reverse";

type End = Tour["accessPoints"][number];

export interface Use {
  way: StageWay;
  from: Place | null;
  to: Place | null;
  /** Where one can arrive or leave, with its stops; null at a target or where it isn't known. */
  start: End | null;
  end: End | null;
  ascentM: number | null;
  descentM: number | null;
}

/** The ways a tour can be done, the usual one first. */
function usesOf(tour: Tour): Use[] {
  const { ascentM, descentM } = tour;
  const [start = null, end = null] = tour.accessPoints;
  const target = isClimb(tour.activity) ? null : knownTarget(tour);
  if (tour.routeType === "round-trip") {
    const whole: Use = { way: "whole", from: start, to: start, start, end: start, ascentM, descentM };
    return !target || !start || samePlace(start, target)
      ? [whole]
      : [
          whole,
          { way: "up", from: start, to: target, start, end: null, ascentM, descentM: 0 },
          { way: "down", from: target, to: start, start: null, end: start, ascentM: 0, descentM },
        ];
  }
  const forward: Use = { way: "whole", from: start, to: end ?? target, start, end, ascentM, descentM };
  return tour.oneWay || !end
    ? [forward]
    : [forward, { way: "reverse", from: end, to: start, start: end, end: start, ascentM: descentM, descentM: ascentM }];
}

const meets = (before: Use, after: Use) =>
  before.to !== null && after.from !== null && samePlace(before.to, after.from);

/** Each tour the way that meets the most of the ones beside it; the usual way where that makes no difference. */
export function combine(tours: readonly Tour[]): Use[] {
  let chains: { uses: Use[]; meeting: number }[] = [{ uses: [], meeting: 0 }];
  for (const tour of tours) {
    chains = usesOf(tour).flatMap((use) => {
      const next = chains.map(({ uses, meeting }) => {
        const last = uses.at(-1);
        return { uses: [...uses, use], meeting: meeting + (last && meets(last, use) ? 1 : 0) };
      });
      const most = Math.max(...next.map(({ meeting }) => meeting));
      return next.find(({ meeting }) => meeting === most) ?? [];
    });
  }
  const most = Math.max(...chains.map(({ meeting }) => meeting));
  return chains.find(({ meeting }) => meeting === most)?.uses ?? [];
}

type Vertex = readonly number[];

const placeOf = ([lon = 0, lat = 0]: Vertex) => ({ lon, lat });

/** Whether the line starts nearer `to` than `from`. */
function isBackwards(line: readonly Vertex[], from: Place, to: Place): boolean {
  const [first, last] = [line[0], line.at(-1)];
  if (!first || !last) {
    return false;
  }
  const along = distanceKm(placeOf(first), from.position) + distanceKm(placeOf(last), to.position);
  const against = distanceKm(placeOf(first), to.position) + distanceKm(placeOf(last), from.position);
  return against < along;
}

/**
 * The part of a stage's line that is done, in that direction. The way up ends and the way down starts at the vertex
 * nearest the target. Many sources draw only the way up: the way down is then the same way back.
 */
export function lineAsDone(line: readonly Vertex[], { way, from, to }: Pick<Use, "way" | "from" | "to">): Vertex[] {
  if (!from || !to || samePlace(from, to)) {
    return [...line];
  }
  if (way === "whole" || way === "reverse") {
    return isBackwards(line, from, to) ? line.toReversed() : [...line];
  }
  const [target, valley] = way === "up" ? [to, from] : [from, to];
  const distances = line.map((vertex) => distanceKm(placeOf(vertex), target.position));
  const top = distances.indexOf(Math.min(...distances));
  const leadsToValley = (end: Vertex | undefined) =>
    !!end && distanceKm(placeOf(end), valley.position) < distanceKm(placeOf(end), target.position);
  const before = leadsToValley(line[0]) ? line.slice(0, top + 1) : null;
  const after = leadsToValley(line.at(-1)) ? line.slice(top) : null;
  if (way === "up") {
    return before ?? after?.toReversed() ?? [...line];
  }
  return after ?? before?.toReversed() ?? [...line];
}

/** Signposted stages often go on across the village they ended in. */
const MAX_WALK_KM = 1;

/** Where a stage doesn't start near the end of the one before: the two places. */
export function gapBetween(before: Use, after: Use): { from: string; to: string } | null {
  const [end, start] = [before.to, after.from];
  return end && start && distanceKm(end.position, start.position) > MAX_WALK_KM
    ? { from: end.name, to: start.name }
    : null;
}

/** The sum, null when a stage has no value. */
export function total(values: readonly (number | null)[]): number | null {
  return values.reduce<number | null>((sum, value) => (sum === null || value === null ? null : sum + value), 0);
}

/** What can come before the first stage and after the last, as they are done here. */
export function openConnections(first: Tour, last: Tour, uses: readonly Use[], tours: readonly Tour[]): Connection[] {
  const before = uses[0]?.way === "whole" ? connections(first, tours) : [];
  const after = ["whole", "up"].includes(uses.at(-1)?.way ?? "") ? connections(last, tours) : [];
  return [
    ...before.flatMap((found) =>
      found.relation === "before" || found.relation === "both" ? [{ ...found, relation: "before" as const }] : [],
    ),
    ...after.flatMap((found) =>
      found.relation === "after" || found.relation === "both" ? [{ ...found, relation: "after" as const }] : [],
    ),
    ...after.filter(({ relation }) => relation === "descent"),
  ];
}

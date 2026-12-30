import { partsOf, shownWith } from "@/lib/tours/variant-group";

/**
 * The colors of a tour's route and its variants on the map, at most seven, the most different ones first.
 * Searched by computer (December 2026): any two also differ with red, green and blue color blindness. None is blue,
 * like the map's water, or as dark as its paths, and each has at least 4.5:1 to white, the lines' edge and the
 * numbers. The numbers tell the routes apart without color.
 */
const ROUTE_COLORS = ["#440099", "#007700", "#9900ee", "#bb2277", "#661144", "#554400", "#6655aa"] as const;

export type StageKind = "previous" | "next";
/** By stage kind: the IDs, or which of their parts is on the map. */
export type Stages<T> = Readonly<Record<StageKind, T>>;

/** Of the numbers of routes that aren't on the map. */
export const OFF_MAP = "#555555";

/** How a route is marked on the map, in the card and in the tables. */
export interface RouteMark {
  number: number;
  color: string;
  /** Its line's style: solid for a tour and its variants, dotted for the previous stages, dashed for the next ones. */
  kind: "variant" | StageKind;
}

const colorAt = (index: number) => ROUTE_COLORS[index % ROUTE_COLORS.length] ?? ROUTE_COLORS[0];

/** The number and color of each route shown with the tour `id`: the same whichever of them is chosen. */
export function routeMarks(id: number, group: readonly number[]): ReadonlyMap<number, RouteMark> {
  return new Map(
    shownWith(id, group).map((route, i) => [route.id, { number: route.number, color: colorAt(i), kind: "variant" }]),
  );
}

/**
 * The marks of the stages on the map: of each kind the part `shown`. They go on with the colors after the variants',
 * so with few routes each has its own; with more, the line's style tells those of the same color apart.
 */
export function stageMarks(
  id: number,
  group: readonly number[],
  stages: Stages<readonly number[]>,
  shown: Stages<number>,
): Stages<ReadonlyMap<number, RouteMark>> {
  const marksOf = (kind: StageKind, firstColor: number) =>
    new Map(
      (partsOf(stages[kind])[shown[kind]] ?? []).map((route, i) => [
        route.id,
        { number: route.number, color: colorAt(firstColor + i), kind },
      ]),
    );
  const variants = shownWith(id, group).length;
  // Not by the part shown, or the next stages would change their colors with it.
  const previous = partsOf(stages.previous)[0]?.length ?? 0;
  return { previous: marksOf("previous", variants), next: marksOf("next", variants + previous) };
}

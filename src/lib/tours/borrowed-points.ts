import { distanceKm } from "../geo";
import type { Tour } from "./loaded";

type Point = Tour["points"][number];
type End = Pick<Tour["accessPoints"][number], "kind" | "position">;

/** Waypoints this close are the same place. */
const SAME_PLACE_KM = 0.2;

/** Waypoints that are there for lack of others. */
const FILLERS: readonly Point["kind"][] = ["stop", "place", "top"];

const isClimbKind = ({ kind }: Point) => kind === "crag" || kind === "waterfall";

/**
 * A tour's waypoints with those of the same tour on Camptocamp, which names summits, passes and huts
 * swisstopo doesn't. Where both have one, the tour's own stays, unless it only fills a gap; a crag or
 * waterfall is added next to any other, as the climbing is there. A hut the tour starts or ends at (`ends`)
 * is in the table already.
 * `along` is how far along the tour's line each waypoint is (0 to 1), by node ID.
 */
export function withBorrowed(
  own: readonly Point[],
  ends: readonly End[],
  borrowed: readonly Point[],
  order: readonly number[] | null,
  along: ReadonlyMap<number, number>,
): { points: Point[]; order: number[] | null } {
  const near = (a: Pick<Point, "position">, b: Pick<Point, "position">) =>
    distanceKm(a.position, b.position) <= SAME_PLACE_KM;
  const added = borrowed.filter(
    (point) =>
      !FILLERS.includes(point.kind) &&
      ![...own, ...ends].some(
        (other) =>
          near(other, point) &&
          (isClimbKind(point) ? other.kind === point.kind : other.kind !== null && !FILLERS.includes(other.kind)),
      ),
  );
  const place = (id: number) => along.get(id) ?? 0;
  const points = [...own, ...added].sort(
    (a, b) => (b.elevationM ?? -Infinity) - (a.elevationM ?? -Infinity) || a.id - b.id,
  );
  const ordered = order && [...order];
  for (const { id } of added) {
    // Never before the start.
    const next = ordered?.findIndex((other, i) => i > 0 && place(other) > place(id)) ?? -1;
    ordered?.splice(next < 0 ? ordered.length : next, 0, id);
  }
  return { points, order: ordered };
}

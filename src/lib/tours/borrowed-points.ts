import { distanceKm } from "../geo";
import type { Tour } from "./loaded";

type Point = Tour["points"][number];

/** Waypoints this close are the same place. */
const SAME_PLACE_KM = 0.2;

/**
 * A tour's waypoints with those of the same tour on Camptocamp, which names summits, passes and huts the
 * official sources don't. Where both have one, the tour's own stays, unless it is only a high point.
 * `along` is how far along the tour's line each waypoint is (0 to 1), by node ID.
 */
export function withBorrowed(
  own: readonly Point[],
  borrowed: readonly Point[],
  order: readonly number[] | null,
  along: ReadonlyMap<number, number>,
): { points: Point[]; order: number[] | null } {
  const near = (a: Point, b: Point) => distanceKm(a.position, b.position) <= SAME_PLACE_KM;
  const added = borrowed.filter(
    (point) => point.kind !== "high-point" && !own.some((other) => other.kind !== "high-point" && near(other, point)),
  );
  const kept = own.filter((point) => point.kind !== "high-point" || !added.some((other) => near(other, point)));
  const gone = new Set(own.filter((point) => !kept.includes(point)).map(({ id }) => id));
  const place = (id: number) => along.get(id) ?? 0;
  const points = [...kept, ...added].sort(
    (a, b) => (b.elevationM ?? -Infinity) - (a.elevationM ?? -Infinity) || a.id - b.id,
  );
  const ordered = order?.filter((id) => !gone.has(id)) ?? null;
  for (const { id } of added) {
    // Never before the start.
    const next = ordered?.findIndex((other, i) => i > 0 && place(other) > place(id)) ?? -1;
    ordered?.splice(next < 0 ? ordered.length : next, 0, id);
  }
  return { points, order: ordered };
}

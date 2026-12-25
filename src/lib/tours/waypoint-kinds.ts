/**
 * The kinds of places on a route, the same for every source: a summit is a summit, with one icon,
 * whether swisstopo or Camptocamp says so.
 */
export const POINT_KINDS = [
  "summit",
  "pass",
  "hut",
  "crag",
  "waterfall",
  "lake",
  "lift",
  "stop",
  /** A place with a local name only. */
  "place",
  /** The highest place of a route that isn't any of the others; without a name when swisstopo has none there. */
  "top",
] as const;

export type PointKind = (typeof POINT_KINDS)[number];

/** The kinds swisstopo's names give, so what a start or end can be. */
export const NAMED_KINDS = ["hut", "summit", "pass", "stop", "lift", "place"] as const satisfies PointKind[];

export type NamedKind = (typeof NAMED_KINDS)[number];

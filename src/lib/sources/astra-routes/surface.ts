import { z } from "zod";
import type { Surface, SurfaceKm } from "../../tours/surface";
import { distanceM, readParts, type Vertex } from "../geopackage";

/**
 * The surface of ASTRA's routes, from the table `Weg` of its files: the network the routes run on, in short pieces
 * with a surface each. Nothing links a piece to its routes, but the lines of both have the same vertices, so each
 * stretch of a route finds its piece.
 */

const waySchema = z.object({
  /** Empty for a ride, and where the source has none. */
  BelagTLM: z.enum(["paved", "unpaved", "unknown", ""]),
  /** 1 for a single trail. */
  IsSTrail: z.union([z.literal(0), z.literal(1)]),
  /** By boat, bus or lift ("Gondelbahn"); empty for a way. */
  VerkehrM: z.string(),
  geom: z.instanceof(Uint8Array),
});

type Ground = Surface | "ride";

/** The surface at each stretch between two vertices, by `stretchKey`. */
export type Surfaces = ReadonlyMap<number, Ground>;

/** A stretch by its middle, to 10 cm, as one number: the same in both directions. */
const stretchKey = (a: Vertex, b: Vertex) => Math.round((a[0] + b[0]) * 5) * 1e8 + Math.round((a[1] + b[1]) * 5);

/**
 * The surfaces of the network's pieces, up to 1.3 million stretches. Throws on a surface it doesn't know. Single trails
 * count as such only on request: Wanderland marks just 4 of its 78,006 pieces (December 2026).
 */
export function readSurfaces(ways: readonly unknown[], withSingleTrails: boolean): Surfaces {
  const surfaces = new Map<number, Ground>();
  for (const row of ways) {
    const way = waySchema.parse(row);
    const ground = groundOf(way, withSingleTrails);
    for (const [a, b] of readParts(way.geom).flatMap(stretches)) {
      surfaces.set(stretchKey(a, b), ground);
    }
  }
  return surfaces;
}

function groundOf({ BelagTLM, IsSTrail, VerkehrM }: z.infer<typeof waySchema>, withSingleTrails: boolean): Ground {
  if (VerkehrM !== "") {
    return "ride";
  }
  return withSingleTrails && IsSTrail === 1 ? "singleTrail" : BelagTLM || "unknown";
}

const stretches = (part: readonly Vertex[]) =>
  part.slice(1).flatMap((vertex, i): [Vertex, Vertex][] => {
    const previous = part[i];
    return previous ? [[previous, vertex]] : [];
  });

/** The kilometers of a route's line on each surface; null when none is known. */
export function surfaceOf(line: Uint8Array, surfaces: Surfaces): SurfaceKm | null {
  const meters: Record<Ground, number> = { paved: 0, unpaved: 0, singleTrail: 0, unknown: 0, ride: 0 };
  for (const [a, b] of readParts(line).flatMap(stretches)) {
    meters[surfaces.get(stretchKey(a, b)) ?? "unknown"] += distanceM(a, b);
  }
  const { ride: _, ...ground } = meters;
  if (ground.paved + ground.unpaved + ground.singleTrail === 0) {
    return null;
  }
  const km = (value: number) => Math.round(value / 10) / 100;
  return {
    paved: km(ground.paved),
    unpaved: km(ground.unpaved),
    singleTrail: km(ground.singleTrail),
    unknown: km(ground.unknown),
  };
}

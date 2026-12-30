/** What a route's ground is; single trail is a part of its own, whatever its surface. */
const SURFACES = ["paved", "unpaved", "singleTrail", "unknown"] as const;
export type Surface = (typeof SURFACES)[number];

/** The kilometers on each surface, without those by boat, bus or lift; calculated from the source's data at import. */
export type SurfaceKm = Record<Surface, number>;

export interface SurfacePart {
  surface: Surface;
  km: number;
  /** Of all the kilometers in `SurfaceKm`, 0 to 1. */
  share: number;
}

/** The surfaces on the way that are at least 50 m long, always in the same order. */
export function surfaceParts(km: SurfaceKm): SurfacePart[] {
  const shown = SURFACES.map((surface) => ({ surface, km: km[surface] })).filter((part) => part.km >= 0.05);
  const total = shown.reduce((sum, part) => sum + part.km, 0);
  return shown.map((part) => ({ ...part, share: part.km / total }));
}

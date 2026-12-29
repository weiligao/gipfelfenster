import type { LonLat } from "../geo";

/** A tour to look for notices on. */
export interface NoticeTour {
  id: number;
  line: readonly LonLat[] | null;
  waypoints: readonly (LonLat & { name: string })[];
}

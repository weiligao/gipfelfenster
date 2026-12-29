import type { Polygon } from "../polygon";
import type { TourClosure } from "./closures";
import type { TourFiring } from "./firing";
import type { TourWildlife } from "./wildlife";

/** What a map draws of the notices on a tour. */
export interface NoticeShapes {
  closed: [lon: number, lat: number][][];
  zones: Polygon[];
  wildlife: Polygon[];
}

interface WithNotices {
  closures: { value: TourClosure[] } | null;
  firing: { value: TourFiring } | null;
}

/**
 * The closed stretches, the zones with firing and the wildlife zones in season as text, so that a map draws the same
 * ones only once.
 */
export function noticeShapes(tours: readonly WithNotices[], wildlife: TourWildlife | null = null): string {
  const shapes: NoticeShapes = {
    closed: tours.flatMap(({ closures }) =>
      (closures?.value ?? []).flatMap(({ stretches }) => stretches.map(({ line }) => line)),
    ),
    zones: tours.flatMap(({ firing }) => (firing?.value.firing ?? []).flatMap(({ outline }) => outline)),
    wildlife: (wildlife?.zones ?? []).flatMap(({ outline }) => outline),
  };
  return JSON.stringify(shapes);
}

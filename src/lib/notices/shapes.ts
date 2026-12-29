import type { Polygon } from "./crossing";
import type { TourClosure } from "./closures";
import type { TourFiring } from "./firing";

/** What a map draws of the notices on a tour. */
export interface NoticeShapes {
  closed: [lon: number, lat: number][][];
  zones: Polygon[];
}

interface WithNotices {
  closures: { value: TourClosure[] } | null;
  firing: { value: TourFiring } | null;
}

/** The closed stretches and the zones with firing as text, so that a map draws the same ones only once. */
export function noticeShapes(tours: readonly WithNotices[]): string {
  const shapes: NoticeShapes = {
    closed: tours.flatMap(({ closures }) =>
      (closures?.value ?? []).flatMap(({ stretches }) => stretches.map(({ line }) => line)),
    ),
    zones: tours.flatMap(({ firing }) => (firing?.value.firing ?? []).flatMap(({ outline }) => outline)),
  };
  return JSON.stringify(shapes);
}

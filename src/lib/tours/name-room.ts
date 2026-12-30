import type { LonLat } from "../geo";
import { toPixels } from "./clusters";
import type { TourGeometry } from "./summary";

type Waypoint = TourGeometry["waypoints"][number];

export interface WaypointLabel {
  position: LonLat;
  end: Waypoint["end"];
  /** Null when the waypoint has none, or no room for it. */
  name: string | null;
}

/** As `RouteLabels.tsx` draws them, in pixels: at most `max-w-48` wide, above the waypoint's icon. */
const MAX_WIDTH = 192;
const HEIGHT = 22;
const ABOVE_ICON = 16;
/** A generous mean for semibold 12 px text, so that names never touch. */
const CHARACTER = 7;
const PADDING = 14;
/** A route's number. */
const NUMBER = 28;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const widthOf = (text: string | null) => (text ? text.length * CHARACTER + PADDING : 0);
const overlaps = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2;

/** Which waypoints come first where there isn't room for all: the ends, then the summits. */
export const rankOf = ({ end, kind }: Pick<Waypoint, "end" | "kind">) => (end ? 0 : 2) + (kind === "summit" ? 0 : 1);

/**
 * The labels of a tour's waypoints at `zoom`. "Start" and "Ende" are always there; a name is where it covers no other
 * label and no route's number, those of the ends and the summits first. Zooming in makes room for the others.
 */
export function waypointLabels(
  waypoints: readonly Waypoint[],
  { zoom, numbers, ends }: { zoom: number; numbers: readonly LonLat[]; ends: Record<"start" | "end" | "both", string> },
): WaypointLabel[] {
  const labels = waypoints.map(({ name, end, kind, position }) => {
    const role = end && ends[end];
    const { x, y } = toPixels(position, zoom);
    const box = (width: number): Box => ({
      x,
      y: y - ABOVE_ICON - HEIGHT / 2,
      width: Math.min(MAX_WIDTH, width),
      height: HEIGHT,
    });
    return {
      position,
      end,
      // The import calls an end without a name "Start" or "Ende".
      name: role?.includes(name) ? null : name,
      role: role && box(widthOf(role)),
      whole: box(widthOf(role) + widthOf(name)),
      rank: rankOf({ end, kind }),
    };
  });
  const taken: { of: unknown; box: Box }[] = numbers.map((position) => ({
    of: null,
    box: { ...toPixels(position, zoom), width: NUMBER, height: NUMBER },
  }));
  for (const label of labels) {
    if (label.role) {
      taken.push({ of: label, box: label.role });
    }
  }
  const named = new Set<unknown>();
  for (const label of labels.filter(({ name }) => name).sort((a, b) => a.rank - b.rank)) {
    if (!taken.some(({ of, box }) => of !== label && overlaps(box, label.whole))) {
      taken.push({ of: label, box: label.whole });
      named.add(label);
    }
  }
  return labels.flatMap((label) => {
    const { position, end } = label;
    const name = named.has(label) ? label.name : null;
    return end || name ? [{ position, end, name }] : [];
  });
}

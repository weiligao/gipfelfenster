import type { Map } from "maplibre-gl";
import { rankOf } from "@/lib/tours/name-room";
import type { TourGeometry } from "@/lib/tours/summary";
import { WAYPOINT_PATHS, type WaypointKind } from "../WeatherIcons";

/** In pixels, with the ring's outer edge. */
const SIZE = 26;
const RING = 2.5;
const ICON = 16;
/** The box the icons' paths are drawn in. */
const PATH_BOX = 24;

const imageOf = (kind: WaypointKind, color: string) => `waypoint-${kind}-${color}`;

/** The waypoint table's icon in a ring of the route's color, as a picture for the map; null if the browser can't draw it. */
function drawIcon(kind: WaypointKind, color: string): ImageData | null {
  const ratio = 2;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * ratio;
  canvas.height = SIZE * ratio;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  context.scale(ratio, ratio);
  context.beginPath();
  context.arc(SIZE / 2, SIZE / 2, (SIZE - RING) / 2, 0, 2 * Math.PI);
  context.fillStyle = "#ffffff";
  context.fill();
  context.strokeStyle = color;
  context.lineWidth = RING;
  context.stroke();
  context.translate((SIZE - ICON) / 2, (SIZE - ICON) / 2);
  context.scale(ICON / PATH_BOX, ICON / PATH_BOX);
  context.strokeStyle = "#1f2937";
  context.lineWidth = 2;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const path of WAYPOINT_PATHS[kind]) {
    context.stroke(new Path2D(path));
  }
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** Gives the map the icons `waypointFeatures` names. */
export function addWaypointIcons(map: Map, waypoints: TourGeometry["waypoints"], color: string) {
  for (const { kind } of waypoints) {
    const name = imageOf(kind, color);
    const image = map.hasImage(name) ? null : drawIcon(kind, color);
    if (image) {
      map.addImage(name, image, { pixelRatio: 2 });
    }
  }
}

/** The waypoints as points of the map: a dot each, and an icon where there is room, those of the lowest `rank` first. */
export const waypointFeatures = ({ line, waypoints }: TourGeometry, color: string) =>
  waypoints.map((waypoint) => ({
    type: "Feature" as const,
    // Without a line they are all there is to see.
    properties: { color, radius: line ? 5 : 8, icon: imageOf(waypoint.kind, color), rank: rankOf(waypoint) },
    geometry: { type: "Point" as const, coordinates: [waypoint.position.lon, waypoint.position.lat] },
  }));

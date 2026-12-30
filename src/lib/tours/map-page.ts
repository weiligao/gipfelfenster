import { lonLatToLv95, type LonLat } from "../geo";
import { SWISSTOPO_MAP } from "./sources";

/** The page on swisstopo's map of a tour that has no other: centered on its line, with the layer that shows it. */
export function mapPage(line: readonly LonLat[], layer: string): string {
  const vertices = line.map((vertex) => lonLatToLv95(vertex));
  const middle = (axis: 0 | 1) => {
    const values = vertices.map((vertex) => vertex[axis]);
    return Math.round((Math.min(...values) + Math.max(...values)) / 2);
  };
  return `${SWISSTOPO_MAP}?lang=de&center=${middle(0)},${middle(1)}&z=6&topic=ech&layers=${layer}`;
}

/** swisstopo's layers the visitor can switch on over the map, from the bottom up. */
export const OVERLAYS = [
  {
    id: "slopes",
    layer: "ch.swisstopo.hangneigung-ueber_30",
    /** The last zoom level with tiles. */
    maxTileZoom: 17,
    /** As on map.geo.admin.ch: the map below stays readable. */
    opacity: 0.4,
    /** The colors of swisstopo's legend; the dictionary has their names in the same order. */
    legend: ["#f2e50a", "#f46f24", "#de055b", "#c889bb", "#4b4b4b"],
  },
  {
    id: "trails",
    layer: "ch.swisstopo.swisstlm3d-wanderwege",
    maxTileZoom: 18,
    opacity: 0.8,
    legend: ["#fdc200", "#ff0000", "#0000ff"],
  },
] as const;

export type OverlayId = (typeof OVERLAYS)[number]["id"];

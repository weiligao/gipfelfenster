import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";

/** geo.admin.ch's layers the visitor can switch on over the map, from the bottom up. */
export const OVERLAYS = [
  {
    id: "slopes",
    layers: ["ch.swisstopo.hangneigung-ueber_30"],
    /** The tour types whose maps offer it. */
    activities: TOUR_ACTIVITIES,
    /** The last zoom level with tiles. */
    maxTileZoom: 17,
    /** As on map.geo.admin.ch: the map below stays readable. */
    opacity: 0.4,
    /** The colors of the source's legend; the dictionary has their names in the same order. */
    legend: [
      { color: "#f2e50a", shape: "area" },
      { color: "#f46f24", shape: "area" },
      { color: "#de055b", shape: "area" },
      { color: "#c889bb", shape: "area" },
      { color: "#4b4b4b", shape: "area" },
    ],
  },
  {
    id: "trails",
    layers: ["ch.swisstopo.swisstlm3d-wanderwege"],
    activities: ["hiking", "via_ferrata", "mountaineering", "rock_climbing", "ice_climbing", "mountain_biking"],
    maxTileZoom: 18,
    opacity: 0.8,
    legend: [
      { color: "#fdc200", shape: "line" },
      { color: "#ff0000", shape: "line" },
      { color: "#0000ff", shape: "line" },
    ],
  },
  {
    id: "skiRoutes",
    layers: ["ch.swisstopo-karto.skitouren"],
    activities: ["skitouring"],
    maxTileZoom: 17,
    opacity: 0.8,
    legend: [
      { color: "#0033ff", shape: "line" },
      { color: "#0033ff", shape: "dashes" },
      { color: "#0033ff", shape: "dots" },
    ],
  },
  {
    id: "snowshoeRoutes",
    // ASTRA's below: zoomed out, its tiles tint whole cantons.
    layers: ["ch.astra.schneeschuhwanderwege", "ch.swisstopo-karto.schneeschuhrouten"],
    activities: ["snowshoeing"],
    maxTileZoom: 17,
    opacity: 0.8,
    legend: [
      { color: "#008a79", shape: "line" },
      { color: "#008a79", shape: "dashes" },
      { color: "#8c0a50", shape: "line" },
      { color: "#c384ac4d", shape: "area" },
    ],
  },
  {
    id: "winterTrails",
    layers: ["ch.astra.winterwanderwege"],
    activities: ["winter_hiking"],
    maxTileZoom: 17,
    opacity: 0.8,
    legend: [
      { color: "#e044c2", shape: "line" },
      { color: "#f8b2f84d", shape: "area" },
    ],
  },
  {
    id: "wildlife",
    // The cantons' rest zones and the federal game reserves, where the same limits apply to snow sports.
    layers: ["ch.bafu.wrz-jagdbanngebiete_select", "ch.bafu.wrz-wildruhezonen_portal"],
    activities: TOUR_ACTIVITIES,
    maxTileZoom: 18,
    // The tiles' areas are half see-through already.
    opacity: 1,
    legend: [
      { color: "#fb331780", shape: "area" },
      { color: "#fbc90080", shape: "area" },
      { color: "#38a800", shape: "line" },
      { color: "#38a800", shape: "dashes" },
      { color: "#ff0000", shape: "line" },
    ],
  },
] as const;

export type OverlayId = (typeof OVERLAYS)[number]["id"];

/** Whether the map of this tour type offers the layer. */
export const isOffered = ({ activities }: (typeof OVERLAYS)[number], activity: TourActivity) =>
  (activities as readonly TourActivity[]).includes(activity);

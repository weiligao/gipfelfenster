import {
  Map as MapLibre,
  NavigationControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type RasterTileSource,
  type StyleSpecification,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { ACTIVITY_PROFILES, isOnSnow } from "@/lib/activities";
import type { Messages } from "@/lib/i18n";
import type { TourActivity } from "@/lib/tours/tour";
import { MAP_GRID } from "@/lib/weather/maps";
import { OVERLAYS } from "./overlays";

/**
 * swisstopo's national map in the browser, with layers for a tour's route, its variants and its stages (`useRoutesOnMap.ts`) and
 * for the lines of the other tours in view (`useLinesInView.ts`).
 */

// From this site: the bundler doesn't find the worker next to the library by itself.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

const SWITZERLAND: [number, number, number, number] = [5.9, 45.75, 10.55, 47.85];
/** What swisstopo's map covers, a little beyond the border. */
const COVERED: [number, number, number, number] = [5.2, 45.4, 11.4, 48.2];
export const MAX_ZOOM = 16;

export const NOTHING = { type: "FeatureCollection" as const, features: [] };
/** Set on each feature: a route and its variants have a color each. */
const COLOR: ExpressionSpecification = ["get", "color"];

/** Set on each stage: a tour that is both a previous and a next one has its two lines side by side. */
const OFFSET: ExpressionSpecification = ["get", "offset"];

/** Closed stretches of the chosen tour, and danger zones with firing. */
const NOTICE_COLOR = "#c80000";
/**
 * Wildlife zones in season, orange as the winter map is green and blue. Their dashed edge also tells them apart from the
 * danger zones.
 */
const WILDLIFE_COLOR = "#c25700";

/** The layer that takes the clicks on the variants. */
export const VARIANT_TARGETS = "variant-targets";
/** The one that takes those on the previous and next stages. */
export const STAGE_TARGETS = "stage-targets";
/** The one that takes those on the other tours' lines. */
export const LINE_TARGETS = "line-targets";
/** The chosen tour's line. */
export const ROUTE = "route";

/** From here on the map has the lines of all tours in view: further out they would cover it. */
export const LINES_MIN_ZOOM = 12;
/**
 * The markers' blue for all of them: a gray looks like the map's paths, and the routes have their own colors. Its
 * water is a much lighter blue.
 */
const LINES_COLOR = "#1e5a84";

/** The source and the layer of the weather picture. */
export const WEATHER = "weather";
/** The source of the avalanche danger per region, and its layers. */
export const DANGER = "avalanche";
export const DANGER_LAYERS = [DANGER, "avalanche-borders", "avalanche-levels"];
/** The map below stays readable. */
export const AREA_OPACITY = 0.55;

const tilesOf = (layer: string, format: "jpeg" | "png") =>
  `https://wmts.geo.admin.ch/1.0.0/${layer}/default/current/3857/{z}/{x}/{y}.${format}`;

/** swisstopo's winter map, for tours on snow; its summer map for the others. */
function tilesFor(activity: TourActivity): string {
  const winter = isOnSnow(ACTIVITY_PROFILES[activity]) ? "-winter" : "";
  return tilesOf(`ch.swisstopo.pixelkarte-farbe${winter}`, "jpeg");
}

function styleFor(activity: TourActivity): StyleSpecification {
  // Tiles have 256 pixels: drawn at half that size on dense screens, they stay sharp.
  const tileSize = window.devicePixelRatio > 1 ? 128 : 256;
  return {
    version: 8,
    sources: {
      base: { type: "raster", tiles: [tilesFor(activity)], tileSize, maxzoom: 18, bounds: COVERED },
      ...Object.fromEntries(
        OVERLAYS.flatMap(({ layers, maxTileZoom }) =>
          layers.map((layer) => [
            layer,
            {
              type: "raster" as const,
              tiles: [tilesOf(layer, "png")],
              tileSize,
              maxzoom: maxTileZoom,
              bounds: COVERED,
            },
          ]),
        ),
      ),
      // Empty until `useAreasOnMap` gives it a picture.
      [WEATHER]: {
        type: "image",
        coordinates: [
          [MAP_GRID.west, MAP_GRID.north],
          [MAP_GRID.east, MAP_GRID.north],
          [MAP_GRID.east, MAP_GRID.south],
          [MAP_GRID.west, MAP_GRID.south],
        ],
      },
      [DANGER]: { type: "geojson", data: NOTHING },
      lines: { type: "geojson", data: NOTHING },
      stages: { type: "geojson", data: NOTHING },
      variants: { type: "geojson", data: NOTHING },
      route: { type: "geojson", data: NOTHING },
      closures: { type: "geojson", data: NOTHING },
      firing: { type: "geojson", data: NOTHING },
      "wildlife-zones": { type: "geojson", data: NOTHING },
    },
    layers: [
      // Shown once the map is where it opens (`useRoutesOnMap`), so no tiles load for another place.
      { id: "base", type: "raster", source: "base", layout: { visibility: "none" } },
      {
        id: WEATHER,
        type: "raster",
        source: WEATHER,
        layout: { visibility: "none" },
        paint: { "raster-opacity": AREA_OPACITY, "raster-fade-duration": 0 },
      },
      {
        id: DANGER,
        type: "fill",
        source: DANGER,
        layout: { visibility: "none" },
        paint: { "fill-color": COLOR, "fill-opacity": AREA_OPACITY },
      },
      {
        id: "avalanche-borders",
        type: "line",
        source: DANGER,
        layout: { visibility: "none" },
        paint: { "line-color": "#404040", "line-width": 0.75 },
      },
      {
        // The level as a number too, not only as a color.
        id: "avalanche-levels",
        type: "symbol",
        source: DANGER,
        filter: ["has", "icon"],
        layout: { visibility: "none", "icon-image": ["get", "icon"] },
      },
      // Below the routes; `MapLayers` shows them, and hidden ones load no tiles.
      ...OVERLAYS.flatMap(({ layers, opacity }) =>
        layers.map((layer) => ({
          id: layer,
          type: "raster" as const,
          source: layer,
          layout: { visibility: "none" as const },
          paint: { "raster-opacity": opacity },
        })),
      ),
      {
        id: "wildlife-zones",
        type: "fill",
        source: "wildlife-zones",
        paint: { "fill-color": WILDLIFE_COLOR, "fill-opacity": 0.2 },
      },
      {
        id: "wildlife-zones-outline",
        type: "line",
        source: "wildlife-zones",
        layout: { "line-join": "round" },
        paint: { "line-color": WILDLIFE_COLOR, "line-width": 2, "line-dasharray": [3, 1.5] },
      },
      {
        id: "firing",
        type: "fill",
        source: "firing",
        paint: { "fill-color": NOTICE_COLOR, "fill-opacity": 0.2 },
      },
      {
        id: "firing-outline",
        type: "line",
        source: "firing",
        layout: { "line-join": "round" },
        paint: { "line-color": NOTICE_COLOR, "line-width": 2 },
      },
      {
        id: "lines-casing",
        type: "line",
        source: "lines",
        minzoom: LINES_MIN_ZOOM,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 5 },
      },
      {
        id: "lines",
        type: "line",
        source: "lines",
        minzoom: LINES_MIN_ZOOM,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": LINES_COLOR, "line-width": 2.5 },
      },
      {
        id: LINE_TARGETS,
        type: "line",
        source: "lines",
        minzoom: LINES_MIN_ZOOM,
        paint: { "line-width": 24, "line-opacity": 0 },
      },
      {
        id: "stages-casing",
        type: "line",
        source: "stages",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 6, "line-offset": OFFSET },
      },
      {
        // Dots: dashes without length, with round ends.
        id: "stages-previous",
        type: "line",
        source: "stages",
        filter: ["==", ["get", "kind"], "previous"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLOR, "line-width": 4, "line-offset": OFFSET, "line-dasharray": [0, 1.75] },
      },
      {
        id: "stages-next",
        type: "line",
        source: "stages",
        filter: ["==", ["get", "kind"], "next"],
        layout: { "line-join": "round" },
        paint: { "line-color": COLOR, "line-width": 3, "line-offset": OFFSET, "line-dasharray": [3, 1.75] },
      },
      {
        id: STAGE_TARGETS,
        type: "line",
        source: "stages",
        paint: { "line-width": 24, "line-opacity": 0 },
      },
      {
        id: "variants-casing",
        type: "line",
        source: "variants",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 6 },
      },
      {
        id: "variants",
        type: "line",
        source: "variants",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLOR, "line-width": 3 },
      },
      {
        // Wide enough for a finger; the thin line above shows where it is.
        id: VARIANT_TARGETS,
        type: "line",
        source: "variants",
        paint: { "line-width": 24, "line-opacity": 0 },
      },
      {
        id: "route-casing",
        type: "line",
        source: "route",
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 9 },
      },
      {
        id: ROUTE,
        type: "line",
        source: "route",
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLOR, "line-width": 5 },
      },
      {
        // Over the route: told apart by its dashes, not only by its color.
        id: "closures-casing",
        type: "line",
        source: "closures",
        layout: { "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 9 },
      },
      {
        id: "closures",
        type: "line",
        source: "closures",
        layout: { "line-join": "round" },
        paint: { "line-color": NOTICE_COLOR, "line-width": 5, "line-dasharray": [1.6, 1] },
      },
      {
        id: "waypoints",
        type: "circle",
        source: "route",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": ["get", "radius"],
          "circle-color": "#ffffff",
          "circle-stroke-color": COLOR,
          "circle-stroke-width": 3,
        },
      },
      {
        // Over the dots, which stay where icons would cover each other.
        id: "waypoint-icons",
        type: "symbol",
        source: "route",
        filter: ["==", ["geometry-type"], "Point"],
        layout: { "icon-image": ["get", "icon"], "icon-padding": 0, "symbol-sort-key": ["get", "rank"] },
      },
    ],
  };
}

/** The map in `container`; null until it is ready, "failed" when the browser can't draw it (no WebGL). */
export function useMapLibre(
  container: React.RefObject<HTMLDivElement | null>,
  activity: TourActivity,
  title: string,
  messages: Messages,
) {
  const [map, setMap] = useState<MapLibre | "failed" | null>(null);
  // What the map starts with; a later change of the activity changes its tiles below.
  const initial = useRef({ activity, title, text: messages.map });
  useEffect(() => {
    if (!container.current) {
      return undefined;
    }
    const { text, title: name } = initial.current;
    let created: MapLibre;
    try {
      created = new MapLibre({
        container: container.current,
        style: styleFor(initial.current.activity),
        bounds: SWITZERLAND,
        maxBounds: [4.4, 44.9, 12.2, 48.7],
        maxZoom: MAX_ZOOM,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        // Or a waypoint's icon would hide an avalanche level.
        crossSourceCollisions: false,
        // The credit is a link of the page, below.
        attributionControl: false,
        locale: {
          "Map.Title": name,
          "NavigationControl.ZoomIn": text.zoomIn,
          "NavigationControl.ZoomOut": text.zoomOut,
        },
      });
    } catch {
      queueMicrotask(() => setMap("failed"));
      return undefined;
    }
    created.touchZoomRotate.disableRotation();
    created.keyboard.disableRotation();
    created.addControl(new NavigationControl({ showCompass: false }), "top-right");
    // Not "load", which waits for the tiles.
    void created.once("style.load").then(() => setMap(created));
    return () => {
      setMap(null);
      created.remove();
    };
  }, [container]);

  useEffect(() => {
    // Only when it changes: the same tiles again would load twice.
    if (map !== null && map !== "failed" && initial.current.activity !== activity) {
      initial.current.activity = activity;
      map.getSource<RasterTileSource>("base")?.setTiles([tilesFor(activity)]);
    }
  }, [map, activity]);
  return map;
}

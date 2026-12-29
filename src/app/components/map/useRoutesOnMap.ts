import type { GeoJSONSource, Map as MapLibre, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { boundsOf } from "@/lib/tours/clusters";
import { labelPlaces } from "@/lib/tours/label-places";
import type { LonLat } from "@/lib/geo";
import type { NoticeShapes } from "@/lib/notices/shapes";
import type { TourGeometry } from "@/lib/tours/summary";
import { routeMarks, stageMarks, type RouteMark } from "./colors";
import { useGeometries } from "./useGeometries";
import { LINE_TARGETS, NOTHING, VARIANT_TARGETS } from "./useMapLibre";

export interface RoutePlaces {
  /** Where each line's number goes. */
  onLines: (readonly [id: number, position: LonLat])[];
  /** The tours without a line, by where they start. */
  atStarts: { ids: number[]; position: LonLat }[];
}

function toFeatures({ line, waypoints }: TourGeometry, color: string) {
  // Without a line they are all there is to see.
  const radius = line ? 5 : 8;
  return {
    type: "FeatureCollection" as const,
    features: [
      ...(line
        ? [
            {
              type: "Feature" as const,
              properties: { color },
              geometry: { type: "LineString" as const, coordinates: line },
            },
          ]
        : []),
      ...waypoints.map(({ position }) => ({
        type: "Feature" as const,
        properties: { color, radius },
        geometry: { type: "Point" as const, coordinates: [position.lon, position.lat] },
      })),
    ],
  };
}

const linesOf = (routes: ReadonlyMap<number, TourGeometry>, marks: ReadonlyMap<number, RouteMark>) => ({
  type: "FeatureCollection" as const,
  features: [...routes].flatMap(([id, { line }]) =>
    line
      ? [
          {
            type: "Feature" as const,
            properties: { id, color: marks.get(id)?.color },
            geometry: { type: "LineString" as const, coordinates: line },
          },
        ]
      : [],
  ),
});

const collection = <T>(geometries: T[]) => ({
  type: "FeatureCollection" as const,
  features: geometries.map((geometry) => ({ type: "Feature" as const, properties: {}, geometry })),
});

/** The closed stretches, the danger zones and the wildlife zones as sources of the map. */
function noticeFeatures(notices: string) {
  const { closed, zones, wildlife }: NoticeShapes =
    notices === "" ? { closed: [], zones: [], wildlife: [] } : (JSON.parse(notices) as NoticeShapes);
  return {
    closures: collection(closed.map((coordinates) => ({ type: "LineString" as const, coordinates }))),
    firing: collection(zones.map((coordinates) => ({ type: "Polygon" as const, coordinates }))),
    "wildlife-zones": collection(wildlife.map((coordinates) => ({ type: "Polygon" as const, coordinates }))),
  };
}

const idsOf = (key: string) => key.split(",").filter(Boolean).map(Number);

/**
 * Moves the map to `box`, which lies clear of the card if there is one: beside it on wide screens, above it on phones.
 * With names on its waypoints it leaves room for them at the sides.
 */
function fit(
  map: MapLibre,
  box: [number, number, number, number],
  { hasCard, hasNames, animate }: { hasCard: boolean; hasNames: boolean; animate: boolean },
) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  if (!hasCard) {
    const side = hasNames ? 100 : 40;
    map.fitBounds(box, { padding: { top: 40, right: side, bottom: 40, left: side }, maxZoom: 14, animate });
    return;
  }
  const padding =
    width >= 640
      ? { top: 50, right: hasNames ? 120 : 60, bottom: 50, left: hasNames ? 440 : 380 }
      : {
          top: 50,
          // Clear of the zoom buttons, too.
          right: hasNames ? 130 : 50,
          bottom: Math.round(height * 0.65),
          left: hasNames ? 100 : 30,
        };
  map.fitBounds(box, { padding, maxZoom: 14, animate });
}

/**
 * Draws a tour's route in bold and its variants as thinner lines, each in its color, and moves the map to them. A
 * click on a variant calls `onVariant`. `routeIds` are the tour and its variants, or with `areStages` the stages of
 * one tour, none of them chosen.
 *
 * With the tour it opens with, the map is hidden (`isOpening`) until all routes are known, and then starts there:
 * no flight from the whole of Switzerland, and no second one for the variants.
 */
export function useRoutesOnMap(
  map: MapLibre | null,
  selectedId: number | null,
  routeIds: readonly number[],
  {
    hasCard,
    areStages = false,
    areVariantsKnown = true,
    notices = "",
    onVariant: choose,
  }: {
    hasCard: boolean;
    areStages?: boolean;
    /** Whether `routeIds` has the variants yet. */
    areVariantsKnown?: boolean;
    /** The notices on the tour chosen (`noticeShapes`). */
    notices?: string;
    onVariant: (id: number) => void;
  },
) {
  const [openedWith] = useState(selectedId);
  const routeKey = routeIds.join();
  const marks = useMemo(() => {
    const ids = idsOf(routeKey);
    if (selectedId !== null) {
      return routeMarks(selectedId, ids);
    }
    return stageMarks(areStages ? ids : []);
  }, [selectedId, routeKey, areStages]);
  const drawn = [...marks.keys()];
  const variantIds = drawn.filter((id) => id !== selectedId);
  const variantKey = variantIds.join();
  const geometries = useGeometries(drawn);
  const geometry = selectedId === null ? undefined : geometries.get(selectedId);
  const isOpened = selectedId === openedWith;
  // Only once: later the map stays while other routes load.
  const [isPlaced, setPlaced] = useState(selectedId === null && !areStages);
  const isOpening = !isPlaced && isOpened && !(areVariantsKnown && drawn.every((id) => geometries.has(id)));
  if (!isPlaced && !isOpening) {
    setPlaced(true);
  }
  const color = selectedId === null ? undefined : marks.get(selectedId)?.color;
  useEffect(() => {
    const route = geometry?.value;
    void map?.getSource<GeoJSONSource>("route")?.setData(route && color ? toFeatures(route, color) : NOTHING);
  }, [map, geometry, color]);
  useEffect(() => {
    const routes = new Map<number, TourGeometry>();
    for (const id of idsOf(variantKey)) {
      const route = geometries.get(id)?.value;
      if (route) {
        routes.set(id, route);
      }
    }
    void map?.getSource<GeoJSONSource>("variants")?.setData(linesOf(routes, marks));
  }, [map, geometries, variantKey, marks]);

  useEffect(() => {
    for (const [source, features] of Object.entries(noticeFeatures(notices))) {
      void map?.getSource<GeoJSONSource>(source)?.setData(features);
    }
  }, [map, notices]);

  // Around the route at once, and around its variants too when all are here. The same box for each of them, so
  // the map stays where it is when one switches between them.
  const isComplete = variantIds.length > 0 && variantIds.every((id) => geometries.has(id));
  const shown = geometry || areStages ? [selectedId, ...(isComplete ? variantIds : [])] : [];
  // The numbers stay in place too; a tour without variants needs none.
  const labeledKey = isComplete && shown.length > 0 ? drawn.join() : "";
  const places = useMemo((): RoutePlaces => {
    const lines = new Map<number, [number, number][]>();
    const atStarts = new Map<string, RoutePlaces["atStarts"][number]>();
    for (const id of idsOf(labeledKey)) {
      const { line = null, waypoints = [] } = geometries.get(id)?.value ?? {};
      const start = waypoints.find(({ end }) => end === "start" || end === "both") ?? waypoints[0];
      if (line) {
        lines.set(id, line);
      } else if (start) {
        const key = `${start.position.lon},${start.position.lat}`;
        const others = atStarts.get(key)?.ids ?? [];
        atStarts.set(key, { ids: [...others, id], position: start.position });
      }
    }
    return { onLines: [...labelPlaces(lines)], atStarts: [...atStarts.values()] };
  }, [geometries, labeledKey]);
  const all = shown.flatMap((id) => {
    const route = id === null ? null : geometries.get(id)?.value;
    return route
      ? [
          ...route.waypoints.map((waypoint) => waypoint.position),
          ...(route.line ?? []).map(([lon, lat]) => ({ lon, lat })),
        ]
      : [];
  });
  // Stages put together have none.
  const hasNames = selectedId !== null;
  const box = all.length > 0 && !isOpening ? boundsOf(all).join() : null;
  useEffect(() => {
    if (map && box !== null) {
      const [west = 0, south = 0, east = 0, north = 0] = box.split(",").map(Number);
      fit(map, [west, south, east, north], { hasCard, hasNames, animate: !isOpened });
    }
  }, [map, box, hasCard, hasNames, isOpened]);
  // After the map has moved.
  useEffect(() => {
    if (map && !isOpening) {
      map.setLayoutProperty("base", "visibility", "visible");
    }
  }, [map, isOpening]);

  const onVariant = useEffectEvent(choose);
  useEffect(() => {
    if (!map) {
      return undefined;
    }
    const canvas = map.getCanvas();
    const choosing = (event: MapLayerMouseEvent) => {
      const id: unknown = event.features?.[0]?.properties.id;
      if (typeof id === "number") {
        onVariant(id);
      }
    };
    // For both kinds of lines at once: they overlap, and leaving one mustn't take the pointer from the other.
    const clickable = [VARIANT_TARGETS, LINE_TARGETS];
    const over = () => {
      canvas.style.cursor = "pointer";
    };
    const away = () => {
      canvas.style.cursor = "";
    };
    map.on("click", VARIANT_TARGETS, choosing);
    map.on("mouseenter", clickable, over);
    map.on("mouseleave", clickable, away);
    return () => {
      map.off("click", VARIANT_TARGETS, choosing);
      map.off("mouseenter", clickable, over);
      map.off("mouseleave", clickable, away);
    };
  }, [map]);

  return { geometry, marks, places, isOpening };
}

import type { GeoJSONSource, Map as MapLibre, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo } from "react";
import { boundsOf } from "@/lib/tours/clusters";
import { labelPlaces } from "@/lib/tours/label-places";
import type { TourGeometry } from "@/lib/tours/summary";
import { routeMarks, stageMarks, type RouteMark } from "./colors";
import { useGeometries } from "./useGeometries";
import { NOTHING, VARIANT_TARGETS } from "./useMapLibre";

function toFeatures({ line, waypoints }: TourGeometry, color: string) {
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
        properties: { color },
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

const idsOf = (key: string) => key.split(",").filter(Boolean).map(Number);

/** Moves the map to `box`, which lies clear of the card if there is one: beside it on wide screens, above it on phones. */
function fit(map: MapLibre, box: [number, number, number, number], hasCard: boolean) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  if (!hasCard) {
    map.fitBounds(box, { padding: 40, maxZoom: 14 });
    return;
  }
  const padding =
    width >= 640
      ? { top: 50, right: 60, bottom: 50, left: 380 }
      : { top: 50, right: 50, bottom: Math.round(height * 0.65), left: 30 };
  map.fitBounds(box, { padding, maxZoom: 14 });
}

/**
 * Draws a tour's route in bold and its variants as thinner lines, each in its color, and moves the map to them. A
 * click on a variant calls `onVariant`. With `areStages` the lines are the stages of one tour, none of them chosen.
 */
export function useRoutesOnMap(
  map: MapLibre | null,
  selectedId: number | null,
  variantIds: readonly number[],
  {
    hasCard,
    areStages = false,
    onVariant: choose,
  }: { hasCard: boolean; areStages?: boolean; onVariant: (id: number) => void },
) {
  const geometries = useGeometries(selectedId === null && !areStages ? [] : [selectedId ?? [], variantIds].flat());
  const geometry = selectedId === null ? undefined : geometries.get(selectedId);
  const variantKey = variantIds.join();
  const coloredKey = selectedId === null && !areStages ? "" : [selectedId ?? [], variantIds].flat().join();
  const marks = useMemo(() => (areStages ? stageMarks : routeMarks)(idsOf(coloredKey)), [coloredKey, areStages]);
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

  // Around the route at once, and around its variants too when all are here. The same box for each of them, so
  // the map stays where it is when one switches between them.
  const isComplete = variantIds.length > 0 && variantIds.every((id) => geometries.has(id));
  const shown = geometry || areStages ? [selectedId, ...(isComplete ? variantIds : [])] : [];
  // The numbers stay in place too; a tour without variants needs none.
  const labeledKey =
    isComplete && shown.length > 0
      ? idsOf(shown.filter((id) => id !== null).join())
          .sort((a, b) => a - b)
          .join()
      : "";
  const labels = useMemo(() => {
    const lines = idsOf(labeledKey).flatMap((id) => {
      const line = geometries.get(id)?.value.line;
      return line ? [[id, line] as const] : [];
    });
    return [...labelPlaces(new Map(lines))];
  }, [geometries, labeledKey]);
  const places = shown.flatMap((id) => {
    const route = id === null ? null : geometries.get(id)?.value;
    return route
      ? [
          ...route.waypoints.map((waypoint) => waypoint.position),
          ...(route.line ?? []).map(([lon, lat]) => ({ lon, lat })),
        ]
      : [];
  });
  const box = places.length > 0 ? boundsOf(places).join() : null;
  useEffect(() => {
    if (map && box !== null) {
      const [west = 0, south = 0, east = 0, north = 0] = box.split(",").map(Number);
      fit(map, [west, south, east, north], hasCard);
    }
  }, [map, box, hasCard]);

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
    const over = () => {
      canvas.style.cursor = "pointer";
    };
    const away = () => {
      canvas.style.cursor = "";
    };
    map.on("click", VARIANT_TARGETS, choosing);
    map.on("mouseenter", VARIANT_TARGETS, over);
    map.on("mouseleave", VARIANT_TARGETS, away);
    return () => {
      map.off("click", VARIANT_TARGETS, choosing);
      map.off("mouseenter", VARIANT_TARGETS, over);
      map.off("mouseleave", VARIANT_TARGETS, away);
    };
  }, [map]);

  return { geometry, marks, labels };
}

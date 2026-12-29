import type { GeoJSONSource, Map as MapLibre, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ACTIVITY_SLUG } from "@/lib/tour-search";
import { lineTilesIn, type TourLine } from "@/lib/tours/line-tiles";
import type { TourActivity } from "@/lib/tours/tour";
import { LINE_TARGETS, LINES_MIN_ZOOM, NOTHING, ROUTE, VARIANT_TARGETS } from "./useMapLibre";

/** What the map shows: the whole zoom level and the box in view. */
export interface MapView {
  zoom: number;
  box: [west: number, south: number, east: number, north: number];
}

/** So close to the pointer, a line is the one meant; the lines' targets are wider, for fingers. */
const NEAR_PX = 3;

const toFeatures = (lines: readonly TourLine[]) => ({
  type: "FeatureCollection" as const,
  features: lines.map(({ id, line }) => ({
    type: "Feature" as const,
    properties: { id },
    geometry: { type: "LineString" as const, coordinates: line },
  })),
});

/**
 * Fetches the lines of an activity's tours in view, once zoomed in. What is loaded stays; a failed tile is asked for
 * again after the next move.
 */
function useLineTiles(activity: TourActivity, view: MapView | null): readonly TourLine[] {
  const [tiles, setTiles] = useState<ReadonlyMap<string, readonly TourLine[]>>(new Map());
  const requested = useRef(new Set<string>());
  const urls = useMemo(
    () =>
      view && view.zoom >= LINES_MIN_ZOOM
        ? lineTilesIn(view.box).map(({ x, y }) => `/api/tours/lines/${ACTIVITY_SLUG[activity]}/${x}/${y}`)
        : [],
    [activity, view],
  );
  useEffect(() => {
    const load = async (url: string) => {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`GET ${url}: ${response.status}`);
        }
        const { lines } = (await response.json()) as { lines: TourLine[] };
        setTiles((before) => new Map(before).set(url, lines));
      } catch {
        requested.current.delete(url);
      }
    };
    for (const url of urls) {
      if (!requested.current.has(url)) {
        requested.current.add(url);
        void load(url);
      }
    }
  }, [urls]);
  const key = urls.join(" ");
  return useMemo(() => {
    // A line is in every tile it touches.
    const lines = new Map<number, TourLine>();
    for (const url of key.split(" ")) {
      for (const line of tiles.get(url) ?? []) {
        lines.set(line.id, line);
      }
    }
    return [...lines.values()];
  }, [tiles, key]);
}

/**
 * Draws the lines of the tours in view, thin and in one color, below the chosen tour's: those of `shownIds`, the
 * map's markers, without `drawnIds`, which have a line of their own. A click calls `onChoose` with the tour, or with
 * all of them where several share the way. The markers and the list are the equivalent for keyboards.
 */
export function useLinesInView(
  map: MapLibre | null,
  view: MapView | null,
  {
    activity,
    shownIds,
    drawnIds,
    onChoose,
  }: {
    activity: TourActivity;
    shownIds: ReadonlySet<number>;
    drawnIds: readonly number[];
    onChoose: (ids: number[]) => void;
  },
) {
  const loaded = useLineTiles(activity, view);
  const drawnKey = drawnIds.join();
  const lines = useMemo(() => {
    const drawn = new Set(drawnKey.split(",").filter(Boolean).map(Number));
    return loaded.filter(({ id }) => shownIds.has(id) && !drawn.has(id));
  }, [loaded, shownIds, drawnKey]);
  useEffect(() => {
    void map?.getSource<GeoJSONSource>("lines")?.setData(lines.length > 0 ? toFeatures(lines) : NOTHING);
  }, [map, lines]);

  const choose = useEffectEvent(onChoose);
  useEffect(() => {
    if (!map) {
      return undefined;
    }
    const choosing = ({ point: { x, y }, features = [] }: MapLayerMouseEvent) => {
      // The chosen tour's line and its variants' lie on top.
      if (map.queryRenderedFeatures([x, y], { layers: [ROUTE, VARIANT_TARGETS] }).length > 0) {
        return;
      }
      const near = map.queryRenderedFeatures(
        [
          [x - NEAR_PX, y - NEAR_PX],
          [x + NEAR_PX, y + NEAR_PX],
        ],
        { layers: ["lines"] },
      );
      const ids = (near.length > 0 ? near : features).map(({ properties }): unknown => properties.id);
      choose([...new Set(ids.filter((id) => typeof id === "number"))]);
    };
    map.on("click", LINE_TARGETS, choosing);
    return () => {
      map.off("click", LINE_TARGETS, choosing);
    };
  }, [map]);
}

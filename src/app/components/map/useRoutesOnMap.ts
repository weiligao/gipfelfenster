import type { GeoJSONSource, Map as MapLibre, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { boundsOf } from "@/lib/tours/clusters";
import { labelPlaces } from "@/lib/tours/label-places";
import type { LonLat } from "@/lib/geo";
import type { NoticeShapes } from "@/lib/notices/shapes";
import type { Sourced } from "@/lib/sourced";
import type { TourGeometry } from "@/lib/tours/summary";
import { routeMarks, type RouteMark, type Stages } from "./colors";
import { useGeometries, type Geometries } from "./useGeometries";
import { LINE_TARGETS, NOTHING, STAGE_TARGETS, VARIANT_TARGETS } from "./useMapLibre";
import { addWaypointIcons, waypointFeatures } from "./waypoints";

/** A route on the map; a tour that is both a previous and a next stage is two. */
interface Drawn {
  key: string;
  id: number;
  mark: RouteMark;
}

export interface RoutePlaces {
  /** Where each line's number goes. */
  onLines: (Drawn & { position: LonLat })[];
  /** The tours without a line, by where they start. */
  atStarts: { routes: Drawn[]; position: LonLat }[];
}

const NO_STAGES: Stages<ReadonlyMap<number, RouteMark>> = { previous: new Map(), next: new Map() };

const drawnOf = (marks: ReadonlyMap<number, RouteMark>): Drawn[] =>
  [...marks].map(([id, mark]) => ({ key: `${mark.kind}-${id}`, id, mark }));

type Box = [west: number, south: number, east: number, north: number];

/** Every place a route goes to. */
const positionsOf = (geometry: Sourced<TourGeometry> | null | undefined): LonLat[] =>
  geometry
    ? [
        ...geometry.value.waypoints.map(({ position }) => position),
        ...(geometry.value.line ?? []).map(([lon, lat]) => ({ lon, lat })),
      ]
    : [];

/** `box` with half its size more on each side: stages lead away, and further on the tour itself would get too small. */
function around([west, south, east, north]: Box): Box {
  // A degree of latitude is about 1.5 times as long as one of longitude here.
  const lat = Math.max(north - south, (east - west) / 1.5) / 2;
  return [west - lat * 1.5, south - lat, east + lat * 1.5, north + lat];
}

const isIn = ([west, south, east, north]: Box, { lon, lat }: LonLat) =>
  lon >= west && lon <= east && lat >= south && lat <= north;

function toFeatures(route: TourGeometry, color: string) {
  const { line } = route;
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
      ...waypointFeatures(route, color),
    ],
  };
}

function linesOf(routes: readonly Drawn[], geometries: Geometries) {
  const isTwice = ({ id }: Drawn) => routes.filter((route) => route.id === id).length > 1;
  return {
    type: "FeatureCollection" as const,
    features: routes.flatMap((route) => {
      const { id, mark } = route;
      const line = geometries.get(id)?.value.line;
      const side = mark.kind === "previous" ? -3 : 3;
      return line
        ? [
            {
              type: "Feature" as const,
              properties: { id, color: mark.color, kind: mark.kind, offset: isTwice(route) ? side : 0 },
              geometry: { type: "LineString" as const, coordinates: line },
            },
          ]
        : [];
    }),
  };
}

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
  box: Box,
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
 * What the map moves to and where the numbers go: around the route at once, and around the others when all of their kind
 * are here. Its variants have the same box, so the map stays where it is when one switches between them, unless their
 * stages differ. The numbers stay in place too; a tour without variants needs none.
 */
function viewOf(
  selectedId: number | null,
  marks: ReadonlyMap<number, RouteMark>,
  stages: readonly Drawn[],
  geometries: Geometries,
): { extent: Box | null; places: RoutePlaces } {
  const areHere = (routes: readonly Drawn[]) => routes.every(({ id }) => geometries.has(id));
  const group = drawnOf(marks);
  const variants = group.length > 1 && areHere(group) ? group : [];
  const own = variants.length > 0 ? variants : group.filter(({ id }) => id === selectedId);
  const positions = own.flatMap(({ id }) => positionsOf(geometries.get(id)));
  if (selectedId === null || !geometries.get(selectedId) || positions.length === 0) {
    return { extent: null, places: { onLines: [], atStarts: [] } };
  }
  const limit = around(boundsOf(positions));
  const besides = areHere(stages) ? stages : [];
  const near = besides.flatMap(({ id }) => positionsOf(geometries.get(id)).filter((position) => isIn(limit, position)));

  const lines = new Map<string, [number, number][]>();
  const atStarts = new Map<string, RoutePlaces["atStarts"][number]>();
  const numbered = [...variants, ...besides];
  // Without variants the chosen line has no number, but the stages' numbers keep clear of it.
  for (const route of variants.length > 0 ? numbered : [...own, ...besides]) {
    const { line = null, waypoints = [] } = geometries.get(route.id)?.value ?? {};
    const start = waypoints.find(({ end }) => end === "start" || end === "both") ?? waypoints[0];
    if (line) {
      const inView = line.filter(([lon, lat]) => isIn(limit, { lon, lat }));
      lines.set(route.key, inView.length > 0 ? inView : line);
    } else if (start && numbered.includes(route)) {
      const key = `${start.position.lon},${start.position.lat}`;
      const others = atStarts.get(key)?.routes ?? [];
      atStarts.set(key, { routes: [...others, route], position: start.position });
    }
  }
  const labels = labelPlaces(lines);
  return {
    extent: boundsOf([...positions, ...near]),
    places: {
      onLines: numbered.flatMap((route) => {
        const position = labels.get(route.key);
        return position ? [{ ...route, position }] : [];
      }),
      atStarts: [...atStarts.values()],
    },
  };
}

/**
 * Draws a tour's route in bold, its variants as thinner lines and its stages as dotted and dashed ones, each in its
 * color, and moves the map to them. A click on one calls `onChoose`. `routeIds` are the tour and its variants.
 *
 * With the tour it opens with, the map is hidden (`isOpening`) until all routes are known, and then starts there:
 * no flight from the whole of Switzerland, and no second one for the variants and stages.
 */
export function useRoutesOnMap(
  map: MapLibre | null,
  selectedId: number | null,
  routeIds: readonly number[],
  {
    hasCard,
    areVariantsKnown = true,
    notices = "",
    stages = NO_STAGES,
    onChoose: choose,
  }: {
    hasCard: boolean;
    /** Whether `routeIds` has the variants yet. */
    areVariantsKnown?: boolean;
    /** The notices on the tour chosen (`noticeShapes`). */
    notices?: string;
    /** Those on the map. */
    stages?: Stages<ReadonlyMap<number, RouteMark>>;
    onChoose: (id: number) => void;
  },
) {
  const [openedWith] = useState(selectedId);
  const routeKey = routeIds.join();
  const marks = useMemo(
    () => (selectedId === null ? new Map<number, RouteMark>() : routeMarks(selectedId, idsOf(routeKey))),
    [selectedId, routeKey],
  );
  const drawn = [...marks.keys()];
  const besides = useMemo(() => [...drawnOf(stages.previous), ...drawnOf(stages.next)], [stages]);
  const geometries = useGeometries([...drawn, ...besides.map(({ id }) => id)]);
  const areStagesKnown = besides.every(({ id }) => geometries.has(id));
  const geometry = selectedId === null ? undefined : geometries.get(selectedId);
  const isOpened = selectedId === openedWith;
  // Only once: later the map stays while other routes load.
  const [isPlaced, setPlaced] = useState(selectedId === null);
  const isOpening =
    !isPlaced && isOpened && !(areVariantsKnown && drawn.every((id) => geometries.has(id)) && areStagesKnown);
  if (!isPlaced && !isOpening) {
    setPlaced(true);
  }
  const color = selectedId === null ? undefined : marks.get(selectedId)?.color;
  useEffect(() => {
    const route = geometry?.value;
    if (map && route && color) {
      addWaypointIcons(map, route.waypoints, color);
    }
    void map?.getSource<GeoJSONSource>("route")?.setData(route && color ? toFeatures(route, color) : NOTHING);
  }, [map, geometry, color]);
  useEffect(() => {
    const variants = drawnOf(marks).filter(({ id }) => id !== selectedId);
    void map?.getSource<GeoJSONSource>("variants")?.setData(linesOf(variants, geometries));
  }, [map, geometries, selectedId, marks]);
  useEffect(() => {
    void map?.getSource<GeoJSONSource>("stages")?.setData(linesOf(besides, geometries));
  }, [map, geometries, besides]);

  useEffect(() => {
    for (const [source, features] of Object.entries(noticeFeatures(notices))) {
      void map?.getSource<GeoJSONSource>(source)?.setData(features);
    }
  }, [map, notices]);

  const hasNames = selectedId !== null;
  const { extent, places } = useMemo(
    () => viewOf(selectedId, marks, besides, geometries),
    [selectedId, marks, besides, geometries],
  );
  // It waits for the stages, or it would move twice.
  const box = extent && !isOpening && areStagesKnown ? extent.join() : null;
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

  const onChoose = useEffectEvent(choose);
  useEffect(() => {
    if (!map) {
      return undefined;
    }
    const canvas = map.getCanvas();
    const choosing = (event: MapLayerMouseEvent) => {
      const id: unknown = event.features?.[0]?.properties.id;
      if (typeof id === "number") {
        onChoose(id);
      }
    };
    // For all kinds of lines at once: they overlap, and leaving one mustn't take the pointer from the other.
    const chosen = [VARIANT_TARGETS, STAGE_TARGETS];
    const clickable = [...chosen, LINE_TARGETS];
    const over = () => {
      canvas.style.cursor = "pointer";
    };
    const away = () => {
      canvas.style.cursor = "";
    };
    map.on("click", chosen, choosing);
    map.on("mouseenter", clickable, over);
    map.on("mouseleave", clickable, away);
    return () => {
      map.off("click", chosen, choosing);
      map.off("mouseenter", clickable, over);
      map.off("mouseleave", clickable, away);
    };
  }, [map]);

  return { geometry, marks, places, isOpening };
}

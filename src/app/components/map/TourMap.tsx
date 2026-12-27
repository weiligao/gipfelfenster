"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  Map as MapLibre,
  NavigationControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type MapLayerMouseEvent,
  type RasterTileSource,
  type StyleSpecification,
} from "maplibre-gl";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { parseTourQuery, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { boundsOf, clusterMarkers, type Cluster } from "@/lib/tours/clusters";
import { labelPlaces } from "@/lib/tours/label-places";
import { MAX_OTHER_ROUTES, type TourGeometry, type TourMarker, type TourSummary } from "@/lib/tours/summary";
import type { TourActivity } from "@/lib/tours/tour";
import { ExternalLink } from "../ExternalLink";
import { useUpcomingQuery } from "../SearchShell";
import { RouteNumber } from "../TourLinks";
import { MissingIcon, RatingIcon } from "../WeatherIcons";
import { routeMarks, type RouteMark } from "./colors";
import { MapLabel, MapPin } from "./MapPin";
import { PlaceCard, TourCard } from "./TourCard";
import { useJson } from "../useJson";
import { useGeometries } from "./useGeometries";
import { worse } from "./worse";

/**
 * The matching tours on swisstopo's national map: one marker per tour at its highest waypoint,
 * close ones grouped. Choosing a tour draws its route, with its variants as thinner lines in other colors to
 * switch to, each with a number, and opens a card. The list has the same tours, for whoever can't use the map.
 */

// From this site: the bundler doesn't find the worker next to the library by itself.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

const SWITZERLAND: [number, number, number, number] = [5.9, 45.75, 10.55, 47.85];
/** What swisstopo's map covers, a little beyond the border. */
const COVERED: [number, number, number, number] = [5.2, 45.4, 11.4, 48.2];
const MAX_ZOOM = 16;
/** Markers closer than this are grouped, so each can be hit with a finger. */
const GROUP_PX = 44;
const NOTHING = { type: "FeatureCollection" as const, features: [] };
/** Set on each feature: a route and its variants have a color each. */
const COLOR: ExpressionSpecification = ["get", "color"];

/** The layer that takes the clicks on the variants. */
const VARIANT_TARGETS = "variant-targets";

/** swisstopo's winter map, for tours on snow; its summer map for the others. */
function tilesFor(activity: TourActivity): string {
  const winter = activity === "skitouring" || activity === "snowshoeing";
  return `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe${winter ? "-winter" : ""}/default/current/3857/{z}/{x}/{y}.jpeg`;
}

function styleFor(activity: TourActivity): StyleSpecification {
  // Tiles have 256 pixels: drawn at half that size on dense screens, they stay sharp.
  const tileSize = window.devicePixelRatio > 1 ? 128 : 256;
  return {
    version: 8,
    sources: {
      base: { type: "raster", tiles: [tilesFor(activity)], tileSize, maxzoom: 18, bounds: COVERED },
      variants: { type: "geojson", data: NOTHING },
      route: { type: "geojson", data: NOTHING },
    },
    layers: [
      { id: "base", type: "raster", source: "base" },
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
        id: "route",
        type: "line",
        source: "route",
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLOR, "line-width": 5 },
      },
      {
        id: "waypoints",
        type: "circle",
        source: "route",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#ffffff",
          "circle-stroke-color": COLOR,
          "circle-stroke-width": 3,
        },
      },
    ],
  };
}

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

/** Moves the map so that `box` lies clear of the card: beside it on wide screens, above it on phones. */
function fit(map: MapLibre, box: [number, number, number, number]) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const padding =
    width >= 640
      ? { top: 50, right: 60, bottom: 50, left: 380 }
      : { top: 50, right: 50, bottom: Math.round(height * 0.65), left: 30 };
  map.fitBounds(box, { padding, maxZoom: 14 });
}

/** The map in `container`; null until it is ready, "failed" when the browser can't draw it (no WebGL). */
function useMapLibre(container: React.RefObject<HTMLDivElement | null>, activity: TourActivity, messages: Messages) {
  const [map, setMap] = useState<MapLibre | "failed" | null>(null);
  // What the map starts with; later changes of the activity change its tiles below.
  const initial = useRef({ activity, text: messages.map });
  useEffect(() => {
    if (!container.current) {
      return undefined;
    }
    const { text } = initial.current;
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
        // The credit is a link of the page, below.
        attributionControl: false,
        locale: {
          "Map.Title": text.title,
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
    void created.once("load").then(() => setMap(created));
    return () => {
      setMap(null);
      created.remove();
    };
  }, [container]);

  useEffect(() => {
    if (map !== null && map !== "failed") {
      map.getSource<RasterTileSource>("base")?.setTiles([tilesFor(activity)]);
    }
  }, [map, activity]);
  return map;
}

/** The search for the map's tours: the one just applied, so they load while the server still renders the page. */
function useMapSearch(search: TourSearch): TourSearch {
  const query = useUpcomingQuery();
  const upcoming = useMemo(() => (query === null ? null : parseTourQuery(query)), [query]);
  return upcoming?.view === "map" ? upcoming : search;
}

/** The whole zoom level and the box in view, a little wider than the map; new after every move. */
function useView(map: MapLibre | null) {
  const [view, setView] = useState<{ zoom: number; box: [number, number, number, number] } | null>(null);
  useEffect(() => {
    if (!map) {
      return undefined;
    }
    const read = () => {
      const bounds = map.getBounds();
      const [lon, lat] = [(bounds.getEast() - bounds.getWest()) / 10, (bounds.getNorth() - bounds.getSouth()) / 10];
      setView({
        zoom: Math.floor(map.getZoom()),
        box: [bounds.getWest() - lon, bounds.getSouth() - lat, bounds.getEast() + lon, bounds.getNorth() + lat],
      });
    };
    read();
    map.on("moveend", read);
    return () => {
      map.off("moveend", read);
    };
  }, [map]);
  return view;
}

export function TourMap({
  search: rendered,
  withTravel,
  withWeather,
  messages,
}: {
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
}) {
  const text = messages.map;
  const container = useRef<HTMLDivElement>(null);
  const search = useMapSearch(rendered);
  const loaded = useMapLibre(container, search.activity, messages);
  const map = loaded === "failed" ? null : loaded;
  const view = useView(map);
  // From the URL itself: choosing a tour changes it without the server, whose `search` keeps the one before.
  const linkedTour = parseTourQuery(useSearchParams().toString()).tour;
  // With the tour the page was opened with, as the filters may leave it out, until its card is closed. Not with
  // the one chosen since: switching between variants would load every marker again.
  const markersTour = linkedTour === null ? null : search.tour;
  const url = `/api/tours/map${tourSearchQuery({ ...search, view: "map", tour: markersTour })}`;
  const answer = useJson<{ tours: TourMarker[] }>(url);
  const markers = answer?.data?.tours;
  const failed = answer?.url === url && answer.data === null;
  /** The tours chosen: one opens its card, several at one place a list of them. */
  const [chosen, setChosen] = useState<number[]>(linkedTour === null ? [] : [linkedTour]);
  /** The variant switched to, until the URL names it. */
  const [switching, setSwitching] = useState<number | null>(null);
  // Also after Back, or a link to another tour.
  const [linked, setLinked] = useState(linkedTour);
  if (linked !== linkedTour) {
    setLinked(linkedTour);
    setSwitching(null);
    // Once the URL names none, only that one closes: another one may have been chosen instead.
    setChosen(linkedTour === null ? chosen.filter((id) => id !== linked) : [linkedTour]);
  }
  /** Chooses these tours; the URL keeps its tour only while it is one of them. */
  const pick = (ids: number[]) => {
    setChosen(ids);
    setSwitching(null);
    if (linkedTour !== null && !ids.includes(linkedTour)) {
      window.history.replaceState(null, "", `/${tourSearchQuery({ ...search, tour: null })}`);
    }
  };

  const clusters = useMemo(
    () => (markers && view ? clusterMarkers(markers, view.zoom, GROUP_PX) : []),
    [markers, view],
  );
  // A tour the changed filters no longer find is no longer chosen, unless the URL names it.
  const open = (markers ?? []).filter((marker) => chosen.includes(marker.id));
  const [only] = chosen;
  const named = chosen.length === 1 && (only === linkedTour || only === switching) ? only : undefined;
  const chosenId = named ?? (open.length === 1 ? open[0]?.id : undefined);
  const tourUrl =
    chosenId === undefined ? null : `/api/tours/${chosenId}${tourSearchQuery({ ...search, view: "list", tour: null })}`;
  const tourAnswer = useJson<TourSummary>(tourUrl);
  // The last tour loaded: while the next one loads, its variants tell whether that is one of them.
  const answered = tourAnswer?.data ?? null;
  // The map has a color for each of the first variants only.
  const last = answered && { ...answered, moreRoutes: answered.moreRoutes.slice(0, MAX_OTHER_ROUTES) };
  const target = last ? [{ id: last.id, title: last.title }, ...last.moreRoutes] : [];
  const selectedId = chosenId ?? null;
  // Its title is known from the map, or from the tour itself or one of its variants if the filters leave it out.
  const selected: Pick<TourMarker, "id" | "title"> | undefined = [...open, ...target].find(({ id }) => id === chosenId);
  const variantsKnown = target.some(({ id }) => id === selectedId);
  const variantIds = variantsKnown ? target.map(({ id }) => id).filter((id) => id !== selectedId) : [];
  const tourFailed = tourAnswer?.url === tourUrl && tourAnswer.data === null;

  const geometries = useGeometries(selectedId === null ? [] : [selectedId, ...variantIds]);
  const geometry = selectedId === null ? undefined : geometries.get(selectedId);
  const variantKey = variantIds.join();
  const coloredKey = selectedId === null ? "" : [selectedId, ...variantIds].join();
  const marks = useMemo(() => routeMarks(idsOf(coloredKey)), [coloredKey]);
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
  const shown = geometry ? [selectedId, ...(isComplete ? variantIds : [])] : [];
  // The numbers stay in place too; a tour without variants needs none.
  const labeledKey =
    isComplete && shown.length > 0
      ? idsOf(shown.join())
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
      fit(map, [west, south, east, north]);
    }
  }, [map, box]);

  /** Switches to a variant of the tour chosen; the URL names it, as the filters may leave it out. The page stays the same, so the server isn't asked. */
  const showVariant = (id: number) => {
    setChosen([id]);
    setSwitching(id);
    window.history.pushState(null, "", `/${tourSearchQuery({ ...search, tour: id })}`);
  };
  const onVariant = useEffectEvent(showVariant);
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

  let routeNote: string | null = null;
  if (geometry === null) {
    routeNote = text.routeError;
  } else if (geometry?.value.line === null) {
    routeNote = fill(text.noLine, { source: geometry.source.name });
  }

  const close = () => {
    pick([]);
    // Its button on the map may be gone or grouped by now.
    map?.getCanvas().focus({ preventScroll: true });
  };
  const choose = (cluster: Cluster<TourMarker>) => {
    if (!map) {
      return;
    }
    const box = boundsOf(cluster.markers.map((marker) => marker.position));
    const apart = box[0] !== box[2] || box[1] !== box[3];
    if (cluster.markers.length > 1 && apart && map.getZoom() < MAX_ZOOM) {
      // The button goes away with the zoom: keep the focus on the map.
      map.getCanvas().focus({ preventScroll: true });
      map.fitBounds(box, { padding: 80, maxZoom: MAX_ZOOM });
      return;
    }
    pick(cluster.markers.map((marker) => marker.id));
  };

  if (loaded === "failed") {
    return (
      <p role="alert" className="px-4 py-12 text-center text-sm text-rock-700">
        {text.unsupported}
      </p>
    );
  }
  const inView = ({ position: { lon, lat } }: Cluster<TourMarker>) =>
    view !== null && lon >= view.box[0] && lat >= view.box[1] && lon <= view.box[2] && lat <= view.box[3];
  return (
    <div className="relative h-[70svh] min-h-96 overflow-hidden rounded-b-lg">
      <div ref={container} className="h-full w-full bg-rock-100" />
      {map &&
        clusters.filter(inView).map((cluster) => {
          const [first] = cluster.markers;
          const count = cluster.markers.length;
          if (count > 1) {
            return (
              <MapPin
                key={first.id}
                map={map}
                position={cluster.position}
                label={fill(text.group, { count })}
                onClick={() => choose(cluster)}
                className="h-9 min-w-9 border-2 border-white bg-[#1e5a84] px-1.5 text-sm font-semibold text-white tabular-nums"
              >
                {count}
              </MapPin>
            );
          }
          const rating = worse(first);
          return (
            <MapPin
              key={first.id}
              map={map}
              position={first.position}
              label={fill(text.marker, {
                title: first.title,
                rating: rating ? messages.tour.ratings[rating] : text.unrated,
              })}
              onClick={() => choose(cluster)}
              className={`h-8 w-8 bg-surface ${first.id === selectedId ? "ring-3 ring-[#1e5a84]" : ""}`}
            >
              {rating ? <RatingIcon rating={rating} /> : <MissingIcon label={text.unrated} />}
            </MapPin>
          );
        })}
      {map &&
        labels.map(([id, position]) => {
          const mark = marks.get(id);
          return (
            mark && (
              <MapLabel key={id} map={map} position={position}>
                <RouteNumber mark={mark} isChosen={id === selectedId} />
              </MapLabel>
            )
          );
        })}
      <p className="absolute top-2 left-2 rounded bg-surface/90 px-1.5 py-0.5 text-xs text-rock-700">
        <ExternalLink href="https://www.swisstopo.admin.ch" messages={messages}>
          © swisstopo
        </ExternalLink>
      </p>
      {failed && (
        <p
          role="alert"
          className="absolute inset-x-12 top-12 rounded-md bg-surface p-3 text-center text-sm text-rock-800 shadow"
        >
          {text.loadError}
        </p>
      )}
      {!failed && markers?.length === 0 && (
        <p className="absolute inset-x-12 top-12 rounded-md bg-surface p-3 text-center text-sm text-rock-800 shadow">
          {messages.results.none}
        </p>
      )}
      <p role="status" className="sr-only">
        {markers ? fill(text.shown, { count: markers.length }) : ""}
      </p>
      {selected && (
        <TourCard
          key={selected.id}
          title={selected.title}
          tour={last?.id === selected.id ? last : null}
          failed={tourFailed}
          search={search}
          routeNote={routeNote}
          withTravel={withTravel}
          withWeather={withWeather}
          marks={marks}
          onVariant={showVariant}
          onClose={close}
          messages={messages}
        />
      )}
      {open.length > 1 && (
        <PlaceCard markers={open} onChoose={(id) => pick([id])} onClose={close} messages={messages} />
      )}
    </div>
  );
}

"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  Map as MapLibre,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type RasterTileSource,
  type StyleSpecification,
} from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { boundsOf, clusterMarkers, type Cluster } from "@/lib/tours/clusters";
import type { TourGeometry, TourMarker } from "@/lib/tours/summary";
import type { TourActivity } from "@/lib/tours/tour";
import { ExternalLink } from "../ExternalLink";
import { useApplySearch } from "../SearchShell";
import { MissingIcon, RatingIcon } from "../WeatherIcons";
import { MapPin } from "./MapPin";
import { PlaceCard, TourCard } from "./TourCard";
import { useJson } from "../useJson";
import { worse } from "./worse";

/**
 * The matching tours on swisstopo's national map: one marker per tour at its highest waypoint,
 * close ones grouped. Choosing a tour draws its route and opens a card. The list has the same
 * tours, for whoever can't use the map.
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
/** The accent color of the light theme: the map is light in the dark theme too. */
const ROUTE_COLOR = "#1e5a84";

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
      route: { type: "geojson", data: NOTHING },
    },
    layers: [
      { id: "base", type: "raster", source: "base" },
      {
        id: "route-casing",
        type: "line",
        source: "route",
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 7 },
      },
      {
        id: "route",
        type: "line",
        source: "route",
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ROUTE_COLOR, "line-width": 4 },
      },
      {
        id: "waypoints",
        type: "circle",
        source: "route",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#ffffff",
          "circle-stroke-color": ROUTE_COLOR,
          "circle-stroke-width": 3,
        },
      },
    ],
  };
}

function toFeatures({ line, waypoints }: TourGeometry) {
  return {
    type: "FeatureCollection" as const,
    features: [
      ...(line
        ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: line } }]
        : []),
      ...waypoints.map(({ position }) => ({
        type: "Feature" as const,
        properties: {},
        geometry: { type: "Point" as const, coordinates: [position.lon, position.lat] },
      })),
    ],
  };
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
  search,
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
  const loaded = useMapLibre(container, search.activity, messages);
  const map = loaded === "failed" ? null : loaded;
  const view = useView(map);
  // With the tour chosen by the URL, which the filters may leave out.
  const url = `/api/tours/map${tourSearchQuery(search)}`;
  const answer = useJson<{ tours: TourMarker[] }>(url);
  const markers = answer?.data?.tours;
  const failed = answer?.url === url && answer.data === null;
  /** The tours chosen: one opens its card, several at one place a list of them. */
  const [chosen, setChosen] = useState<number[]>(search.tour === null ? [] : [search.tour]);
  // Also after Back, or a link to another tour.
  const [linked, setLinked] = useState(search.tour);
  if (linked !== search.tour) {
    setLinked(search.tour);
    // Once the URL names none, only that one closes: another one may have been chosen instead.
    setChosen(search.tour === null ? chosen.filter((id) => id !== linked) : [search.tour]);
  }
  const apply = useApplySearch();
  /** Chooses these tours; the URL keeps its tour only while it is one of them. */
  const pick = (ids: number[]) => {
    setChosen(ids);
    if (search.tour !== null && !ids.includes(search.tour)) {
      apply(tourSearchQuery({ ...search, tour: null }));
    }
  };

  const clusters = useMemo(
    () => (markers && view ? clusterMarkers(markers, view.zoom, GROUP_PX) : []),
    [markers, view],
  );
  // A tour the changed filters no longer find is no longer chosen.
  const open = (markers ?? []).filter((marker) => chosen.includes(marker.id));
  const [selected] = open.length === 1 ? open : [];
  const selectedId = selected?.id ?? null;

  const geometryUrl = selectedId === null ? null : `/api/tours/${selectedId}/geometry`;
  const geometryAnswer = useJson<Sourced<TourGeometry>>(geometryUrl);
  const geometry = geometryAnswer?.url === geometryUrl ? geometryAnswer : null;
  useEffect(() => {
    if (!map) {
      return;
    }
    const route = geometry?.data?.value;
    void map.getSource<GeoJSONSource>("route")?.setData(route ? toFeatures(route) : NOTHING);
    if (route) {
      const box = boundsOf([
        ...route.waypoints.map((waypoint) => waypoint.position),
        ...(route.line ?? []).map(([lon, lat]) => ({ lon, lat })),
      ]);
      // Clear of the card: beside it on wide screens, above it on phones.
      const { clientWidth: width, clientHeight: height } = map.getContainer();
      const padding =
        width >= 640
          ? { top: 50, right: 60, bottom: 50, left: 380 }
          : { top: 50, right: 50, bottom: Math.round(height * 0.65), left: 30 };
      map.fitBounds(box, { padding, maxZoom: 14 });
    }
  }, [map, geometry]);

  let routeNote: string | null = null;
  if (geometry?.data === null) {
    routeNote = text.routeError;
  } else if (geometry?.data?.value.line === null) {
    routeNote = fill(text.noLine, { source: geometry.data.source.name });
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
          marker={selected}
          search={search}
          routeNote={routeNote}
          withTravel={withTravel}
          withWeather={withWeather}
          onChoose={(id) => pick([id])}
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

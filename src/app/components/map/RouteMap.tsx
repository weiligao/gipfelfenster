"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useRef } from "react";
import { fill, type Messages } from "@/lib/i18n";
import type { TourActivity } from "@/lib/tours/tour";
import type { ShownForecast } from "@/lib/weather/maps";
import { ExternalLink } from "../ExternalLink";
import { MapLayers } from "./MapLayers";
import { RouteLabels } from "./RouteLabels";
import { useMapLibre } from "./useMapLibre";
import { useRoutesOnMap } from "./useRoutesOnMap";

/** What the map of a tour's page shows. */
export interface ShownTour {
  id: number;
  activity: TourActivity;
  /** The tour and its variants (`TourWithRoutes.group`). */
  routeIds: readonly number[];
  /** The notices on the tour (`noticeShapes`). */
  notices: string;
  /** The day's forecast, for the weather layers; null without one. */
  forecast: ShownForecast | null;
  /** The day's avalanche bulletin; null without one. */
  bulletin: ShownForecast | null;
}

/** A tour's route with its variants, without the other tours. The page's table is the lines' equivalent for keyboards and screen readers. */
export function RouteMap({
  tour,
  onVariant,
  messages,
}: {
  tour: ShownTour;
  onVariant: (id: number) => void;
  messages: Messages;
}) {
  const container = useRef<HTMLDivElement>(null);
  const loaded = useMapLibre(container, tour.activity, messages.tourPage.map, messages);
  const map = loaded === "failed" ? null : loaded;
  const { geometry, marks, places, isOpening } = useRoutesOnMap(map, tour.id, tour.routeIds, {
    hasCard: false,
    notices: tour.notices,
    onVariant,
  });
  if (loaded === "failed") {
    return <p className="p-4 text-sm text-rock-700">{messages.tourPage.mapUnsupported}</p>;
  }
  return (
    <>
      {/* Not by a class: MapLibre adds its own to this element. */}
      <div ref={container} className="h-full w-full" style={{ visibility: isOpening ? "hidden" : undefined }} />
      {map && (
        <RouteLabels
          map={map}
          selectedId={tour.id}
          route={geometry?.value}
          marks={marks}
          places={places}
          onVariant={onVariant}
          messages={messages}
        />
      )}
      {map && (
        <MapLayers
          map={map}
          activity={tour.activity}
          forecast={tour.forecast}
          bulletin={tour.bulletin}
          messages={messages}
        />
      )}
      <p className="absolute top-2 left-2 rounded bg-surface/90 px-1.5 py-0.5 text-xs text-rock-700">
        <ExternalLink href={`https://www.swisstopo.admin.ch/${messages.locale}`} messages={messages}>
          © swisstopo
        </ExternalLink>
      </p>
      {geometry === null && (
        <p role="alert" className="absolute bottom-2 left-2 rounded bg-surface px-2 py-1 text-xs text-rock-700">
          {messages.map.routeError}
        </p>
      )}
      {geometry?.value.line === null && (
        <p className="absolute right-2 bottom-2 left-2 rounded bg-surface px-2.5 py-1.5 text-sm text-rock-800 shadow sm:right-auto">
          {fill(messages.map.noLine, { source: geometry.source.name })}
        </p>
      )}
    </>
  );
}

"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useRef } from "react";
import { fill, type Messages } from "@/lib/i18n";
import type { TourActivity } from "@/lib/tours/tour";
import { ExternalLink } from "../ExternalLink";
import { RouteNumber } from "../TourLinks";
import { MapLabel } from "./MapPin";
import { useMapLibre } from "./useMapLibre";
import { useRoutesOnMap } from "./useRoutesOnMap";

/** What the map of a tour's page shows. */
export interface ShownTour {
  /** Null for a tour put together from stages, which `variantIds` then are, in order. */
  id: number | null;
  activity: TourActivity;
  /** At most as many as the map has colors for. */
  variantIds: readonly number[];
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
  const { geometry, marks, labels } = useRoutesOnMap(map, tour.id, tour.variantIds, {
    hasCard: false,
    areStages: tour.id === null,
    onVariant,
  });
  if (loaded === "failed") {
    return <p className="p-4 text-sm text-rock-700">{messages.tourPage.mapUnsupported}</p>;
  }
  return (
    <>
      <div ref={container} className="h-full w-full bg-rock-100" />
      {map &&
        labels.map(([id, position]) => {
          const mark = marks.get(id);
          return (
            mark && (
              <MapLabel key={id} map={map} position={position}>
                <RouteNumber mark={mark} isChosen={id === tour.id} />
              </MapLabel>
            )
          );
        })}
      <p className="absolute top-2 left-2 rounded bg-surface/90 px-1.5 py-0.5 text-xs text-rock-700">
        <ExternalLink href="https://www.swisstopo.admin.ch" messages={messages}>
          © swisstopo
        </ExternalLink>
      </p>
      {geometry === null && (
        <p role="alert" className="absolute bottom-2 left-2 rounded bg-surface px-2 py-1 text-xs text-rock-700">
          {messages.map.routeError}
        </p>
      )}
      {geometry?.value.line === null && (
        <p className="absolute right-2 bottom-2 left-2 rounded bg-surface px-2 py-1 text-xs text-rock-700 sm:right-auto">
          {fill(messages.map.noLine, { source: geometry.source.name })}
        </p>
      )}
    </>
  );
}

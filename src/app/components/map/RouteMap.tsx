"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useMemo, useRef } from "react";
import { fill, type Messages } from "@/lib/i18n";
import type { TourActivity } from "@/lib/tours/tour";
import type { ShownForecast } from "@/lib/weather/maps";
import { ExternalLink } from "../ExternalLink";
import { stageMarks, type RouteMark, type StageKind, type Stages } from "./colors";
import { MapLayers } from "./MapLayers";
import { MapLegend } from "./MapLegend";
import { RouteLabels } from "./RouteLabels";
import { useMapLibre } from "./useMapLibre";
import { useRoutesOnMap } from "./useRoutesOnMap";

const NO_MARKS: ReadonlyMap<number, RouteMark> = new Map();

/** What the map of a tour's page shows. */
export interface ShownTour {
  id: number;
  activity: TourActivity;
  /** The tour and its variants (`TourWithRoutes.group`). */
  routeIds: readonly number[];
  /** All its previous and next stages. */
  stages: Stages<readonly number[]>;
  /** Which part of them the map shows. */
  stageParts: Stages<number>;
  /** Which kinds are switched off. */
  hiddenStages: Stages<boolean>;
  /** The notices on the tour (`noticeShapes`). */
  notices: string;
  /** The day's forecast, for the weather layers; null without one. */
  forecast: ShownForecast | null;
  /** The day's avalanche bulletin; null without one. */
  bulletin: ShownForecast | null;
}

/** A tour's route with its variants and stages, without the other tours. The page's tables are the lines' equivalent for keyboards and screen readers. */
export function RouteMap({
  tour,
  onChoose,
  onHideStages,
  messages,
}: {
  tour: ShownTour;
  onChoose: (id: number) => void;
  onHideStages: (kind: StageKind, isHidden: boolean) => void;
  messages: Messages;
}) {
  const container = useRef<HTMLDivElement>(null);
  const loaded = useMapLibre(container, tour.activity, messages.tourPage.map, messages);
  const map = loaded === "failed" ? null : loaded;
  const { id, routeIds, stages, stageParts, hiddenStages } = tour;
  const besides = useMemo(() => stageMarks(id, routeIds, stages, stageParts), [id, routeIds, stages, stageParts]);
  const drawn = useMemo(
    () => ({
      previous: hiddenStages.previous ? NO_MARKS : besides.previous,
      next: hiddenStages.next ? NO_MARKS : besides.next,
    }),
    [besides, hiddenStages],
  );
  const { geometry, marks, places, isOpening } = useRoutesOnMap(map, id, routeIds, {
    stages: drawn,
    hasCard: false,
    notices: tour.notices,
    onChoose,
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
          places={places}
          onChoose={onChoose}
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
      <div className="pointer-events-none absolute right-2 bottom-2 left-2 flex flex-col items-start gap-1">
        <MapLegend
          hasVariants={marks.size > 1}
          stages={besides}
          hidden={hiddenStages}
          onHide={onHideStages}
          messages={messages}
        />
        {geometry === null && (
          <p role="alert" className="rounded bg-surface px-2 py-1 text-xs text-rock-700">
            {messages.map.routeError}
          </p>
        )}
        {geometry?.value.line === null && (
          <p className="rounded bg-surface px-2.5 py-1.5 text-sm text-rock-800 shadow">
            {fill(messages.map.noLine, { source: geometry.source.name })}
          </p>
        )}
      </div>
    </>
  );
}

"use client";

import type { Map } from "maplibre-gl";
import { useSyncExternalStore } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { waypointLabels } from "@/lib/tours/name-room";
import type { TourGeometry } from "@/lib/tours/summary";
import { RouteNumber } from "../TourLinks";
import { MapLabel } from "./MapPin";
import type { RoutePlaces } from "./useRoutesOnMap";

/** The map's zoom once it has settled, as names that come and go on the way there would flicker. */
function useZoom(map: Map): number {
  return useSyncExternalStore(
    (changed) => {
      map.on("zoomend", changed);
      return () => {
        map.off("zoomend", changed);
      };
    },
    () => map.getZoom(),
  );
}

/**
 * On the map: where the chosen tour starts and ends, the names of its waypoints as far as there is room, and the
 * number of each route. Without a line, a tour has its number at its start, a button except for the chosen one, as there is no
 * line to click.
 */
export function RouteLabels({
  map,
  selectedId,
  route,
  places: { onLines, atStarts },
  onChoose,
  messages,
}: {
  map: Map;
  selectedId: number | null;
  /** The chosen tour's; undefined while it loads. */
  route: TourGeometry | undefined;
  places: RoutePlaces;
  onChoose: (id: number) => void;
  messages: Messages;
}) {
  const text = messages.map;
  const zoom = useZoom(map);
  const named = waypointLabels(route?.waypoints ?? [], {
    zoom,
    numbers: onLines.map(({ position }) => position),
    ends: text.ends,
  });
  return (
    <>
      {named.map(({ end, name, position }) => (
        <MapLabel key={`${position.lon},${position.lat}`} map={map} position={position} side="above">
          <span className="flex max-w-48 overflow-hidden rounded border border-white bg-white font-sans text-xs font-semibold whitespace-nowrap shadow-md">
            {end && <span className="shrink-0 bg-[#1f2937] px-1.5 py-0.5 text-white">{text.ends[end]}</span>}
            {name && <span className="truncate px-1.5 py-0.5 text-[#1f2937]">{name}</span>}
          </span>
        </MapLabel>
      ))}
      {onLines.map(({ key, id, mark, position }) => (
        <MapLabel key={key} map={map} position={position}>
          <RouteNumber mark={mark} isChosen={id === selectedId} />
        </MapLabel>
      ))}
      {atStarts.map(({ routes, position }) => (
        <MapLabel key={routes.map(({ key }) => key).join()} map={map} position={position} side="below">
          <span className="flex">
            {routes.map(({ key, id, mark }) =>
              id === selectedId ? (
                <RouteNumber key={key} mark={mark} isChosen />
              ) : (
                <button
                  key={key}
                  type="button"
                  aria-label={fill(text.number[mark.kind], { number: mark.number })}
                  onClick={(event) => {
                    // Not a click on the map, too.
                    event.stopPropagation();
                    onChoose(id);
                  }}
                  className="pointer-events-auto flex size-7 cursor-pointer items-center justify-center rounded-full"
                >
                  <RouteNumber mark={mark} />
                </button>
              ),
            )}
          </span>
        </MapLabel>
      ))}
    </>
  );
}

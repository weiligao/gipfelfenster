"use client";

import type { Map } from "maplibre-gl";
import { useSyncExternalStore } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { waypointLabels } from "@/lib/tours/name-room";
import type { TourGeometry } from "@/lib/tours/summary";
import { RouteNumber } from "../TourLinks";
import type { RouteMark } from "./colors";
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
 * number of each route. Without a line, a tour has its number at its start, a button for a variant, as there is no
 * line to click.
 */
export function RouteLabels({
  map,
  selectedId,
  route,
  marks,
  places: { onLines, atStarts },
  onVariant,
  messages,
}: {
  map: Map;
  selectedId: number | null;
  /** The chosen tour's; undefined while it loads. */
  route: TourGeometry | undefined;
  marks: ReadonlyMap<number, RouteMark>;
  places: RoutePlaces;
  onVariant: (id: number) => void;
  messages: Messages;
}) {
  const text = messages.map;
  const zoom = useZoom(map);
  const named = waypointLabels(route?.waypoints ?? [], {
    zoom,
    numbers: onLines.map(([, position]) => position),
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
      {onLines.map(([id, position]) => {
        const mark = marks.get(id);
        return (
          mark && (
            <MapLabel key={id} map={map} position={position}>
              <RouteNumber mark={mark} isChosen={id === selectedId} />
            </MapLabel>
          )
        );
      })}
      {atStarts.map(({ ids, position }) => (
        <MapLabel key={ids.join()} map={map} position={position} side="below">
          <span className="flex">
            {ids.map((id) => {
              const mark = marks.get(id);
              if (!mark || id === selectedId) {
                return mark && <RouteNumber key={id} mark={mark} isChosen />;
              }
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={fill(text.variant, { number: mark.number })}
                  onClick={(event) => {
                    // Not a click on the map, too.
                    event.stopPropagation();
                    onVariant(id);
                  }}
                  className="pointer-events-auto flex size-7 cursor-pointer items-center justify-center rounded-full"
                >
                  <RouteNumber mark={mark} />
                </button>
              );
            })}
          </span>
        </MapLabel>
      ))}
    </>
  );
}

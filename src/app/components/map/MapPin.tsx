"use client";

import { Marker, type Map } from "maplibre-gl";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { LonLat } from "@/lib/geo";

/** An element that stays at a place on the map; clicks go through it to the map with `pointerEvents` "none". */
function useMarker(map: Map, { lon, lat }: LonLat, pointerEvents: "auto" | "none"): HTMLElement {
  const [element] = useState(() => {
    const created = document.createElement("div");
    created.style.pointerEvents = pointerEvents;
    return created;
  });
  useEffect(() => {
    const marker = new Marker({ element }).setLngLat([lon, lat]).addTo(map);
    // MapLibre names every marker "Map marker"; what is inside has its own name, if any.
    element.removeAttribute("aria-label");
    element.removeAttribute("role");
    element.removeAttribute("tabindex");
    return () => {
      marker.remove();
    };
  }, [map, element, lon, lat]);
  return element;
}

/** Something to see at a place on the map; clicks go to the map below it. */
export function MapLabel({ map, position, children }: { map: Map; position: LonLat; children: ReactNode }) {
  const element = useMarker(map, position, "none");
  return createPortal(children, element);
}

/** A button at a place on the map: a real one, so it works by keyboard and for screen readers. */
export function MapPin({
  map,
  position,
  label,
  onClick,
  children,
  className,
}: {
  map: Map;
  position: LonLat;
  label: string;
  onClick: () => void;
  children: ReactNode;
  className: string;
}) {
  const element = useMarker(map, position, "auto");
  return createPortal(
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        // Not a click on the map, too, which closes the card.
        event.stopPropagation();
        onClick();
      }}
      className={`flex cursor-pointer items-center justify-center rounded-full shadow-md ${className}`}
    >
      {children}
    </button>,
    element,
  );
}

"use client";

import { Marker, type Map } from "maplibre-gl";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { LonLat } from "@/lib/geo";

/** A button at a place on the map: a real one, so it works by keyboard and for screen readers. */
export function MapPin({
  map,
  position: { lon, lat },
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
  const [element] = useState(() => document.createElement("div"));
  useEffect(() => {
    const marker = new Marker({ element }).setLngLat([lon, lat]).addTo(map);
    // MapLibre names every marker "Map marker"; here the button inside has the name.
    element.removeAttribute("aria-label");
    element.removeAttribute("role");
    element.removeAttribute("tabindex");
    return () => {
      marker.remove();
    };
  }, [map, element, lon, lat]);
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

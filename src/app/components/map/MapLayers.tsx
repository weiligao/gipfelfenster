"use client";

import type { Map } from "maplibre-gl";
import { useEffect, useState } from "react";
import type { Messages } from "@/lib/i18n";
import type { TourActivity } from "@/lib/tours/tour";
import { ExternalLink } from "../ExternalLink";
import { Tooltip } from "../Tooltip";
import { isOffered, OVERLAYS, type OverlayId } from "./overlays";

/** How a legend draws its color: the line of a way, dashed or dotted, or the box of an area. */
const SHAPES = {
  area: { height: "h-3", fill: (color: string) => color },
  line: { height: "h-1", fill: (color: string) => color },
  dashes: {
    height: "h-1",
    fill: (color: string) => `repeating-linear-gradient(90deg, ${color} 0 5px, transparent 5px 7.5px)`,
  },
  dots: {
    height: "h-1",
    fill: (color: string) => `radial-gradient(circle, ${color} 1.75px, transparent 2px) 0 0 / 5px 4px`,
  },
};

/**
 * The button below the zoom buttons that opens the layers to switch on: those that fit the tour type, each with its
 * legend while it is on. All are off when the map opens: their tiles load from geo.admin.ch only once the visitor asks
 * for them.
 */
export function MapLayers({ map, activity, messages }: { map: Map; activity: TourActivity; messages: Messages }) {
  const text = messages.map.layers;
  const [shown, setShown] = useState<readonly OverlayId[]>([]);
  const offered = OVERLAYS.filter((overlay) => isOffered(overlay, activity));
  // Another tour type switches off what it doesn't have, so it is still off when the type changes back.
  const kept = shown.filter((id) => offered.some((overlay) => overlay.id === id));
  if (kept.length < shown.length) {
    setShown(kept);
  }
  useEffect(() => {
    for (const { id, layers } of OVERLAYS) {
      for (const layer of layers) {
        map.setLayoutProperty(layer, "visibility", shown.includes(id) ? "visible" : "none");
      }
    }
  }, [map, shown]);
  return (
    <div className="absolute top-[78px] right-2.5">
      <Tooltip
        id="map-layers"
        look="map"
        label={text.title}
        closeLabel={messages.common.close}
        trigger={
          <>
            <span className="sr-only">{text.title}</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinejoin="round"
            >
              <path d="m12 4 9 5-9 5-9-5zM3 14l9 5 9-5" />
            </svg>
          </>
        }
      >
        <ul className="w-64 space-y-1">
          {offered.map(({ id, legend, opacity }) => (
            <li key={id}>
              <label className="flex min-h-6 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={shown.includes(id)}
                  onChange={(event) =>
                    setShown(event.target.checked ? [...shown, id] : shown.filter((other) => other !== id))
                  }
                  className="size-4 accent-accent"
                />
                {text[id].name}
              </label>
              {shown.includes(id) && (
                <div className="mt-1 mb-2 ml-6">
                  <ul className="space-y-0.5">
                    {legend.map(({ color, shape }, index) => (
                      <li key={text[id].legend[index]} className="flex items-center gap-2">
                        <span aria-hidden="true" className={`w-5 shrink-0 bg-white ${SHAPES[shape].height}`}>
                          {/* As see-through as on the map. */}
                          <span className="block h-full" style={{ background: SHAPES[shape].fill(color), opacity }} />
                        </span>
                        {text[id].legend[index]}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-rock-600">{text[id].note}</p>
                  {id === "wildlife" && (
                    <p className="mt-1">
                      <ExternalLink href={`https://www.${text.wildlife.link}`} messages={messages}>
                        {text.wildlife.link}
                      </ExternalLink>
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Tooltip>
    </div>
  );
}

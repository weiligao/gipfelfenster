"use client";

import type { Map } from "maplibre-gl";
import { useEffect, useState } from "react";
import type { Messages } from "@/lib/i18n";
import { Tooltip } from "../Tooltip";
import { OVERLAYS, type OverlayId } from "./overlays";

/**
 * The button below the zoom buttons that opens the layers to switch on, each with its legend while it is on. All are
 * off when the map opens: their tiles load from swisstopo only once the visitor asks for them.
 */
export function MapLayers({ map, messages }: { map: Map; messages: Messages }) {
  const text = messages.map.layers;
  const [shown, setShown] = useState<readonly OverlayId[]>([]);
  useEffect(() => {
    for (const { id } of OVERLAYS) {
      map.setLayoutProperty(id, "visibility", shown.includes(id) ? "visible" : "none");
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
        <ul className="w-56 space-y-1">
          {OVERLAYS.map(({ id, legend, opacity }) => (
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
                    {legend.map((color, index) => (
                      <li key={color} className="flex items-center gap-2">
                        <span aria-hidden="true" className={`w-5 shrink-0 bg-white ${id === "slopes" ? "h-3" : "h-1"}`}>
                          {/* As see-through as on the map. */}
                          <span className="block h-full" style={{ backgroundColor: color, opacity }} />
                        </span>
                        {text[id].legend[index]}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-rock-600">{text[id].note}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Tooltip>
    </div>
  );
}

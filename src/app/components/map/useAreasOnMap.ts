import type { GeoJSONSource, ImageSource, Map } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { DANGER_COLORS, NOT_RATED_COLOR, type DangerArea } from "@/lib/avalanche/map";
import type { Messages } from "@/lib/i18n";
import { DANGER, DANGER_LAYERS, WEATHER } from "./useMapLibre";

/** What lies over the whole map: a weather picture or the avalanche danger per region, by the address of its data. */
export interface ShownAreas {
  kind: "weather" | "avalanche";
  path: string;
}

type Subdivisions = Messages["tour"]["avalanche"]["subdivisions"];

const LAYERS = { weather: [WEATHER], avalanche: DANGER_LAYERS };

/** A level as a picture: the map has no fonts for its text. White around the digits, to read on every color. */
function levelIcon(text: string): ImageData | null {
  const ratio = 2;
  const canvas = document.createElement("canvas");
  canvas.width = 28 * ratio;
  canvas.height = 20 * ratio;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  context.scale(ratio, ratio);
  context.font = "bold 14px sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.lineWidth = 4;
  context.strokeStyle = "#ffffff";
  context.strokeText(text, 14, 10);
  context.fillStyle = "#000000";
  context.fillText(text, 14, 10);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function layDanger(map: Map, areas: readonly DangerArea[], subdivisions: Subdivisions) {
  const features = areas.map(({ rings, level, subdivision }) => {
    const label = level === null ? "" : `${level}${subdivision ? subdivisions[subdivision] : ""}`;
    const icon = `danger-${label}`;
    const image = label && !map.hasImage(icon) ? levelIcon(label) : null;
    if (image) {
      map.addImage(icon, image, { pixelRatio: 2 });
    }
    return {
      type: "Feature" as const,
      properties: { color: level === null ? NOT_RATED_COLOR : DANGER_COLORS[level], ...(label && { icon }) },
      geometry: { type: "Polygon" as const, coordinates: rings.map((ring) => ring.map(([lon, lat]) => [lon, lat])) },
    };
  });
  await map.getSource<GeoJSONSource>(DANGER)?.setData({ type: "FeatureCollection", features });
}

/** Lays them over the map while `shown` isn't null; returns whether they couldn't be loaded. */
export function useAreasOnMap(map: Map, shown: ShownAreas | null, subdivisions: Subdivisions): boolean {
  const [failed, setFailed] = useState<string | null>(null);
  // The language doesn't change while the map is open.
  const signs = useRef(subdivisions);
  const path = shown?.path ?? null;
  const kind = shown?.kind ?? "weather";
  useEffect(() => {
    if (path === null) {
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const setVisible = (visible: boolean) => {
      for (const layer of LAYERS[kind]) {
        // The map may be gone already.
        if (map.getLayer(layer)) {
          map.setLayoutProperty(layer, "visibility", visible ? "visible" : "none");
        }
      }
    };
    const show = async () => {
      try {
        const response = await fetch(path, { signal });
        if (!response.ok) {
          throw new Error(`${path} answered ${response.status}`);
        }
        if (kind === "weather") {
          const image = await createImageBitmap(await response.blob());
          if (!signal.aborted) {
            map.getSource<ImageSource>(WEATHER)?.updateImage({ image });
          }
        } else {
          const { areas } = (await response.json()) as { areas: DangerArea[] };
          if (!signal.aborted) {
            await layDanger(map, areas, signs.current);
          }
        }
        if (!signal.aborted) {
          setVisible(true);
          setFailed(null);
        }
      } catch {
        if (!signal.aborted) {
          setFailed(path);
        }
      }
    };
    void show();
    return () => {
      controller.abort();
      // Not the old areas while the next ones load.
      setVisible(false);
    };
  }, [map, path, kind]);
  return path !== null && failed === path;
}

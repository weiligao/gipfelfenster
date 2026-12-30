import type { ImageSource, Map } from "maplibre-gl";
import { useEffect, useState } from "react";
import { WEATHER } from "./useMapLibre";

/** Lays a weather picture over the map while `path` isn't null; returns whether it couldn't be loaded. */
export function useWeatherOnMap(map: Map, path: string | null): boolean {
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (path === null) {
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const show = async () => {
      try {
        const response = await fetch(path, { signal });
        if (!response.ok) {
          throw new Error(`${path} answered ${response.status}`);
        }
        const image = await createImageBitmap(await response.blob());
        if (!signal.aborted) {
          map.getSource<ImageSource>(WEATHER)?.updateImage({ image });
          map.setLayoutProperty(WEATHER, "visibility", "visible");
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
      // Not the old picture while the next one loads. The map may be gone already.
      if (map.getLayer(WEATHER)) {
        map.setLayoutProperty(WEATHER, "visibility", "none");
      }
    };
  }, [map, path]);
  return path !== null && failed === path;
}

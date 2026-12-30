import type { ImageSource, Map } from "maplibre-gl";
import { useEffect, useState } from "react";
import {
  WEATHER_LAYERS,
  weatherMapPath,
  type DayHalf,
  type ShownForecast,
  type WeatherLayer,
} from "@/lib/weather/maps";

/** Lays a picture over the map while `path` isn't null; returns whether it couldn't be loaded. */
function usePicture(map: Map, layer: WeatherLayer, path: string | null): boolean {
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
          map.getSource<ImageSource>(layer)?.updateImage({ image });
          map.setLayoutProperty(layer, "visibility", "visible");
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
      if (map.getLayer(layer)) {
        map.setLayoutProperty(layer, "visibility", "none");
      }
    };
  }, [map, layer, path]);
  return path !== null && failed === path;
}

/** Lays the weather layers in `shown` over the map; returns whether one couldn't be loaded. */
export function useWeatherOnMap(
  map: Map,
  { shown, forecast, half }: { shown: readonly string[]; forecast: ShownForecast | null; half: DayHalf },
): boolean {
  const pathOf = (layer: WeatherLayer) =>
    forecast && shown.includes(layer) ? weatherMapPath(forecast.version, { day: forecast.day, half, layer }) : null;
  const [below, above] = WEATHER_LAYERS;
  const belowFailed = usePicture(map, below, pathOf(below));
  const aboveFailed = usePicture(map, above, pathOf(above));
  return belowFailed || aboveFailed;
}

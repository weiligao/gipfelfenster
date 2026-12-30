"use client";

import type { Map } from "maplibre-gl";
import { useEffect, useState } from "react";
import { formatAsOf } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import type { TourActivity } from "@/lib/tours/tour";
import {
  DAY_HALVES,
  HALF_HOURS,
  MAP_LAYERS,
  weatherLayersFor,
  weatherMapPath,
  type DayHalf,
  type ShownForecast,
  type WeatherLayer,
} from "@/lib/weather/maps";
import { ExternalLink } from "../ExternalLink";
import { Select } from "../Select";
import { Tooltip } from "../Tooltip";
import { isOffered, OVERLAYS, type OverlayId } from "./overlays";
import { WEATHER_OPACITY } from "./useMapLibre";
import { useWeatherOnMap } from "./useWeatherOnMap";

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

/** What a layer's colors mean, as see-through as on the map. */
function Legend({
  entries,
  opacity,
}: {
  entries: readonly { color: string; shape: keyof typeof SHAPES; name: string | undefined }[];
  opacity: number;
}) {
  return (
    <ul className="space-y-0.5">
      {entries.map(({ color, shape, name }) => (
        <li key={name} className="flex items-center gap-2">
          <span aria-hidden="true" className={`w-5 shrink-0 bg-white ${SHAPES[shape].height}`}>
            <span className="block h-full" style={{ background: SHAPES[shape].fill(color), opacity }} />
          </span>
          {name}
        </li>
      ))}
    </ul>
  );
}

/** The choice of one weather layer, as two colored areas over each other can't be read, and of the half of the day. */
function WeatherChoice({
  layers,
  chosen,
  onChoose,
  half,
  onHalf,
  forecast,
  failed,
  messages,
}: {
  layers: readonly WeatherLayer[];
  chosen: WeatherLayer | null;
  onChoose: (layer: WeatherLayer | null) => void;
  half: DayHalf;
  onHalf: (half: DayHalf) => void;
  forecast: ShownForecast;
  failed: boolean;
  messages: Messages;
}) {
  const text = messages.map.layers;
  return (
    <div className="mt-2 border-t border-rock-200 pt-2">
      <label className="flex items-center gap-2">
        <span>{text.weather}</span>
        <Select
          value={chosen ?? ""}
          onChange={(event) => onChoose(layers.find((layer) => layer === event.target.value) ?? null)}
        >
          <option value="">{text.noWeather}</option>
          {layers.map((layer) => (
            <option key={layer} value={layer}>
              {text[layer].name}
            </option>
          ))}
        </Select>
      </label>
      {chosen && (
        <div className="mt-2">
          {MAP_LAYERS[chosen].per === "half" && (
            <fieldset className="mb-2">
              <legend className="sr-only">{text.half}</legend>
              {DAY_HALVES.map((choice) => (
                <label key={choice} className="flex min-h-6 cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="weather-half"
                    checked={half === choice}
                    onChange={() => onHalf(choice)}
                    className="size-4 accent-accent"
                  />
                  {fill(text.halfHours, { half: messages.tour.halves[choice], ...HALF_HOURS[choice] })}
                </label>
              ))}
            </fieldset>
          )}
          <Legend
            entries={MAP_LAYERS[chosen].colors.map((color, i) => ({
              color,
              shape: "area",
              name: text[chosen].legend[i],
            }))}
            opacity={WEATHER_OPACITY}
          />
          <p className="mt-1 text-rock-600">{text[chosen].note}</p>
          <p className="mt-1 text-rock-600">
            {fill(messages.tour.forecastSource, { time: formatAsOf(forecast.asOf, messages.intlLocale) })}
          </p>
          {failed && (
            <p role="alert" className="mt-1 text-rock-800">
              {text.weatherError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The button below the zoom buttons that opens the layers to switch on: those that fit the tour type, each with its
 * legend while it is on, and on a day with a forecast one of the weather. All are off when the map opens: their pictures load only
 * once the visitor asks for them.
 */
export function MapLayers({
  map,
  activity,
  forecast,
  messages,
}: {
  map: Map;
  activity: TourActivity;
  forecast: ShownForecast | null;
  messages: Messages;
}) {
  const text = messages.map.layers;
  const [shown, setShown] = useState<readonly OverlayId[]>([]);
  const [weather, setWeather] = useState<WeatherLayer | null>(null);
  const [half, setHalf] = useState<DayHalf>("morning");
  const offered = OVERLAYS.filter((overlay) => isOffered(overlay, activity));
  const weatherLayers = forecast ? weatherLayersFor(ACTIVITY_PROFILES[activity]) : [];
  // Another tour type or day switches off what it doesn't have, so it is still off when that changes back.
  const kept = shown.filter((id) => offered.some((overlay) => overlay.id === id));
  if (kept.length < shown.length) {
    setShown(kept);
  }
  if (weather && !weatherLayers.includes(weather)) {
    setWeather(null);
  }
  useEffect(() => {
    for (const { id, layers } of OVERLAYS) {
      for (const layer of layers) {
        map.setLayoutProperty(layer, "visibility", shown.includes(id) ? "visible" : "none");
      }
    }
  }, [map, shown]);
  const weatherFailed = useWeatherOnMap(
    map,
    forecast && weather
      ? weatherMapPath(forecast.version, {
          day: forecast.day,
          part: MAP_LAYERS[weather].per === "half" ? half : "day",
          layer: weather,
        })
      : null,
  );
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
                  <Legend
                    entries={legend.map((entry, i) => ({ ...entry, name: text[id].legend[i] }))}
                    opacity={opacity}
                  />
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
        {forecast && (
          <WeatherChoice
            layers={weatherLayers}
            chosen={weather}
            onChoose={setWeather}
            half={half}
            onHalf={setHalf}
            forecast={forecast}
            failed={weatherFailed}
            messages={messages}
          />
        )}
      </Tooltip>
    </div>
  );
}

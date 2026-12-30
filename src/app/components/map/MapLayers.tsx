"use client";

import type { Map } from "maplibre-gl";
import { useEffect, useState } from "react";
import { DANGER_COLORS, dangerMapPath, NOT_RATED_COLOR } from "@/lib/avalanche/map";
import { formatAsOf } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { BULLETIN_PAGE } from "@/lib/sources/slf/bulletin-link";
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
import { useAreasOnMap, type ShownAreas } from "./useAreasOnMap";
import { AREA_OPACITY } from "./useMapLibre";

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

/** What can lie over the whole map: a weather picture or the avalanche danger. */
type AreaLayer = WeatherLayer | "avalanche";

/** The half of the day of a weather picture that has one per half. */
function HalfChoice({
  half,
  onHalf,
  messages,
}: {
  half: DayHalf;
  onHalf: (half: DayHalf) => void;
  messages: Messages;
}) {
  const text = messages.map.layers;
  return (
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
  );
}

/** What the avalanche danger's colors mean, and SLF's bulletin they are from. */
function DangerLegend({ bulletin, messages }: { bulletin: ShownForecast; messages: Messages }) {
  const { avalanche } = messages.tour;
  const text = messages.map.layers.avalanche;
  const levels = ([1, 2, 3, 4, 5] as const).map((level) => ({
    color: DANGER_COLORS[level],
    shape: "area" as const,
    name: `${level} ${avalanche.levels[level]}`,
  }));
  return (
    <>
      <Legend
        entries={[...levels, { color: NOT_RATED_COLOR, shape: "area", name: text.notRated }]}
        opacity={AREA_OPACITY}
      />
      <p className="mt-1 text-rock-600">{text.note}</p>
      <p className="mt-1">
        <ExternalLink href={BULLETIN_PAGE[messages.locale]} messages={messages}>
          {fill(avalanche.source, { time: formatAsOf(bulletin.asOf, messages.intlLocale) })}
        </ExternalLink>
      </p>
    </>
  );
}

/**
 * The button below the zoom buttons that opens the layers to switch on: those that fit the tour type, each with its
 * legend while it is on, and one of the areas the day has a forecast or a bulletin for, as two colored areas over each
 * other can't be read. All are off when the map opens: they load only once the visitor asks for them.
 */
export function MapLayers({
  map,
  activity,
  forecast,
  bulletin,
  messages,
}: {
  map: Map;
  activity: TourActivity;
  forecast: ShownForecast | null;
  bulletin: ShownForecast | null;
  messages: Messages;
}) {
  const text = messages.map.layers;
  const profile = ACTIVITY_PROFILES[activity];
  const [shown, setShown] = useState<readonly OverlayId[]>([]);
  const [chosen, setChosen] = useState<AreaLayer | null>(null);
  const [half, setHalf] = useState<DayHalf>("morning");
  const offered = OVERLAYS.filter((overlay) => isOffered(overlay, activity));
  const danger = profile.avalanche ? bulletin : null;
  const areaLayers: AreaLayer[] = [
    ...(danger ? (["avalanche"] as const) : []),
    ...(forecast ? weatherLayersFor(profile) : []),
  ];
  // Another tour type or day switches off what it doesn't have, so it is still off when that changes back.
  const kept = shown.filter((id) => offered.some((overlay) => overlay.id === id));
  if (kept.length < shown.length) {
    setShown(kept);
  }
  if (chosen && !areaLayers.includes(chosen)) {
    setChosen(null);
  }
  useEffect(() => {
    for (const { id, layers } of OVERLAYS) {
      for (const layer of layers) {
        map.setLayoutProperty(layer, "visibility", shown.includes(id) ? "visible" : "none");
      }
    }
  }, [map, shown]);
  let areas: ShownAreas | null = null;
  if (chosen === "avalanche") {
    areas = danger && { kind: "avalanche", path: dangerMapPath(danger.version, danger.day) };
  } else if (chosen && forecast) {
    const part = MAP_LAYERS[chosen].per === "half" ? half : "day";
    const place = { day: forecast.day, part, layer: chosen } as const;
    areas = { kind: "weather", path: weatherMapPath(forecast.version, place) };
  }
  const areasFailed = useAreasOnMap(map, areas, messages.tour.avalanche.subdivisions);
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
        {areaLayers.length > 0 && (
          <div className="mt-2 w-64 border-t border-rock-200 pt-2">
            <label className="flex items-center gap-2">
              <span>{text.forecast}</span>
              <Select
                value={chosen ?? ""}
                onChange={(event) => setChosen(areaLayers.find((layer) => layer === event.target.value) ?? null)}
              >
                <option value="">{text.noForecast}</option>
                {areaLayers.map((layer) => (
                  <option key={layer} value={layer}>
                    {text[layer].name}
                  </option>
                ))}
              </Select>
            </label>
            {chosen && (
              <div className="mt-2">
                {chosen === "avalanche"
                  ? danger && <DangerLegend bulletin={danger} messages={messages} />
                  : forecast && (
                      <>
                        {MAP_LAYERS[chosen].per === "half" && (
                          <HalfChoice half={half} onHalf={setHalf} messages={messages} />
                        )}
                        <Legend
                          entries={MAP_LAYERS[chosen].colors.map((color, i) => ({
                            color,
                            shape: "area",
                            name: text[chosen].legend[i],
                          }))}
                          opacity={AREA_OPACITY}
                        />
                        <p className="mt-1 text-rock-600">{text[chosen].note}</p>
                        <p className="mt-1 text-rock-600">
                          {fill(messages.tour.forecastSource, { time: formatAsOf(forecast.asOf, messages.intlLocale) })}
                        </p>
                      </>
                    )}
                {areasFailed && (
                  <p role="alert" className="mt-1 text-rock-800">
                    {text.areasError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Tooltip>
    </div>
  );
}

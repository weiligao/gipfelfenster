/**
 * A tour's weather on one day: the forecast at each of its access points, summits and passes,
 * and its two ratings, weather and conditions.
 */
import type { ActivityProfile } from "../activities";
import { rateConditions, type ConditionsCause } from "../conditions/rating";
import type { Rated } from "../ratings";
import type { PointDay, WeatherPointDay } from "./day";
import { rateWeather, type WeatherCause } from "./rating";

/** One day's forecast at the weather points, by node id, and when it was computed. */
export interface WeatherDay {
  asOf: string;
  points: ReadonlyMap<number, PointDay>;
}

export interface TourWeather {
  /** The tour's points with a forecast that day. */
  points: WeatherPointDay[];
  /** MeteoSwiss's local forecast page for the start (e.g. "andermatt/6490"), if it has one. */
  forecastPlace: string | null;
  /** The weather during the tour, rated by the activity's limits. */
  weather: Rated<WeatherCause>;
  /** The snow on the ground; null when no point has a snow depth. */
  conditions: Rated<ConditionsCause> | null;
}

interface WeatherPlaces {
  accessPoints: readonly { id: number; name: string; elevationM: number | null; forecastPlace: string | null }[];
  points: readonly { id: number; kind: "summit" | "pass"; name: string; elevationM: number | null }[];
}

/** The tour's weather that day, or null when none of its points has a forecast. */
export function tourWeather(
  tour: WeatherPlaces,
  weather: WeatherDay,
  profile: Pick<ActivityProfile, "weatherLimits" | "snow">,
): TourWeather | null {
  const places = [...tour.accessPoints.map((point) => ({ ...point, kind: "access-point" as const })), ...tour.points];
  const points = places.flatMap(({ id, kind, name, elevationM }) => {
    const day = weather.points.get(id);
    return day ? [{ kind, name, elevationM, day }] : [];
  });
  if (points.length === 0) {
    return null;
  }
  const forecastPlace = tour.accessPoints.find((point) => point.forecastPlace !== null)?.forecastPlace ?? null;
  return {
    points,
    forecastPlace,
    weather: rateWeather(points, profile.weatherLimits),
    conditions: rateConditions(points, profile.snow),
  };
}

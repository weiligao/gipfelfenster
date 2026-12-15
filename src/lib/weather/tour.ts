/**
 * A tour's weather on one day: the forecast at each of its access points, summits, passes and huts,
 * the avalanche danger there where a bulletin covers the day, and its two ratings, weather and
 * conditions.
 */
import type { ActivityProfile } from "../activities";
import type { AvalancheDay, AvalancheProblem, DangerLevel, Subdivision } from "../avalanche/bulletin";
import { dangerAt } from "../avalanche/danger";
import { rateConditions, type ConditionsCause, type ConditionsPoint } from "../conditions/rating";
import type { Rated } from "../ratings";
import type { Sourced } from "../sourced";
import { AVALANCHE_SOURCE } from "../tours/sources";
import type { ForecastPage, PointDay } from "./day";
import { rateWeather, type WeatherCause } from "./rating";

/** One day's forecast at the weather points, by node id, and when it was computed. */
export interface WeatherDay {
  asOf: string;
  points: ReadonlyMap<number, PointDay>;
}

/** A warning region's bulletin as the tour's details show it: the problems with their text. */
export interface RegionReport {
  id: string;
  name: string;
  level: DangerLevel;
  subdivision: Subdivision | null;
  problems: (Omit<AvalancheProblem, "text"> & { text: string | null })[];
}

export interface TourWeather {
  /** The tour's points with a forecast that day, each with the avalanche danger where a bulletin covers it. */
  points: ConditionsPoint[];
  /** The weather during the tour, rated by the activity's limits. */
  weather: Rated<WeatherCause>;
  /** The snow on the ground and the avalanche danger; null when no point has a snow depth. */
  conditions: Rated<ConditionsCause> | null;
  /** The bulletins of the warning regions the points lie in; null without one for the day. */
  avalanche: Sourced<RegionReport[]> | null;
}

interface WeatherPlaces {
  /** The aspects of the route's slopes; empty when unknown. */
  aspects: readonly string[];
  accessPoints: readonly { id: number; name: string; elevationM: number | null; forecastPage: ForecastPage | null }[];
  points: readonly {
    id: number;
    kind: "summit" | "pass" | "hut";
    name: string;
    elevationM: number | null;
    forecastPage: ForecastPage | null;
  }[];
}

function report(id: string, avalanche: AvalancheDay): RegionReport | null {
  const region = avalanche.regions[id];
  if (!region) {
    return null;
  }
  return {
    id,
    name: region.name,
    level: region.level,
    subdivision: region.subdivision,
    problems: region.problems.map((problem) => ({
      ...problem,
      text: problem.text === null ? null : (avalanche.texts[problem.text] ?? null),
    })),
  };
}

/** The tour's weather that day, or null when none of its points has a forecast. */
export function tourWeather(
  tour: WeatherPlaces,
  weather: WeatherDay,
  profile: Pick<ActivityProfile, "weatherLimits" | "snow" | "avalanche">,
  avalanche: AvalancheDay | null,
): TourWeather | null {
  const places = [...tour.accessPoints.map((point) => ({ ...point, kind: "access-point" as const })), ...tour.points];
  // Only for activities the danger applies to.
  const bulletin = profile.avalanche ? avalanche : null;
  const points = places.flatMap(({ id, kind, name, elevationM, forecastPage }): ConditionsPoint[] => {
    const day = weather.points.get(id);
    if (!day) {
      return [];
    }
    const regionId = bulletin?.nodeRegions[id];
    const region = regionId === undefined ? undefined : bulletin?.regions[regionId];
    // Without an elevation the waypoint could be anywhere in the bulletin's bands.
    const terrain = { fromM: elevationM ?? -Infinity, toM: elevationM ?? Infinity, aspects: tour.aspects };
    const danger = regionId !== undefined && region ? dangerAt(regionId, region, [terrain]) : null;
    return [{ kind, name, elevationM, forecastPage, day, danger }];
  });
  if (points.length === 0) {
    return null;
  }
  const regionIds = [...new Set(points.flatMap((point) => (point.danger ? [point.danger.regionId] : [])))];
  const reports = bulletin ? regionIds.flatMap((id) => report(id, bulletin) ?? []) : [];
  return {
    points,
    weather: rateWeather(points, profile.weatherLimits),
    conditions: rateConditions(points, profile),
    avalanche:
      bulletin && reports.length > 0
        ? {
            value: reports,
            source: { name: AVALANCHE_SOURCE.name, url: AVALANCHE_SOURCE.url },
            license: AVALANCHE_SOURCE.license,
            asOf: bulletin.publishedAt,
            method: "stated",
          }
        : null,
  };
}

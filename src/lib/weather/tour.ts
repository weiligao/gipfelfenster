/**
 * A tour's weather on one day: the forecast at each of its access points, summits, passes and huts,
 * the avalanche danger there where a bulletin covers the day, the latest snow depth measured at a
 * station nearby (shown only, never rated), and its two ratings, weather and conditions.
 */
import type { ActivityProfile } from "../activities";
import type { AvalancheDay } from "../avalanche/bulletin";
import { dangerAt } from "../avalanche/danger";
import { rateConditions, type ConditionsPoint, type RatedConditions } from "../conditions/rating";
import type { Rated } from "../ratings";
import { provider, type MeasuredSnow, type StationSnow } from "../snow/stations";
import type { Sourced } from "../sourced";
import { AVALANCHE_SOURCE, MEASURED_SNOW_SOURCES } from "../tours/sources";
import type { ForecastPage, PointDay } from "./day";
import { rateWeather, type WeatherCause } from "./rating";

/** One day's forecast at the weather points, by node id, and when it was computed. */
export interface WeatherDay {
  asOf: string;
  points: ReadonlyMap<number, PointDay>;
}

/** A warning region the tour's points lie in, for the link to its bulletin (SLF's PDF has the details). */
export interface RegionReport {
  id: string;
  name: string;
}

/** A point of the tour with its forecast, avalanche danger and measured snow. */
export type TourPoint = ConditionsPoint & {
  /** The latest snow depth at the waypoint's station; null without a station close enough. */
  measured: Sourced<StationSnow> | null;
};

export interface TourWeather {
  /**
   * The tour's points with a forecast that day, each with the avalanche danger where a bulletin
   * covers it and the snow measured nearby.
   */
  points: TourPoint[];
  /** The weather during the tour, rated by the activity's limits. */
  weather: Rated<WeatherCause>;
  /** The snow on the ground and the avalanche danger; null when no point has a snow depth. */
  conditions: RatedConditions | null;
  /** The bulletins of the warning regions the points lie in; null without one for the day. */
  avalanche: Sourced<RegionReport[]> | null;
}

interface WeatherPlaces {
  /** The aspects of the route's slopes; empty when unknown. */
  aspects: readonly string[];
  accessPoints: readonly { id: number; name: string; elevationM: number | null; forecastPage: ForecastPage | null }[];
  points: readonly {
    id: number;
    kind: "summit" | "pass" | "hut" | "crag" | "waterfall";
    name: string;
    elevationM: number | null;
    forecastPage: ForecastPage | null;
  }[];
}

function measuredAt(id: number, snow: MeasuredSnow | null): Sourced<StationSnow> | null {
  const key = snow?.nodeStations[String(id)];
  const station = key === undefined ? undefined : snow?.stations[key];
  if (!station) {
    return null;
  }
  const source = MEASURED_SNOW_SOURCES[provider(station.network)];
  return {
    value: station,
    source: { name: source.name, url: source.url },
    license: source.license,
    asOf: station.measuredAt,
    method: "stated",
  };
}

function report(id: string, avalanche: AvalancheDay): RegionReport | null {
  const region = avalanche.regions[id];
  if (!region) {
    return null;
  }
  return { id, name: region.name };
}

/** The tour's weather that day, or null when none of its points has a forecast. */
export function tourWeather(
  tour: WeatherPlaces,
  weather: WeatherDay,
  profile: Pick<ActivityProfile, "weatherLimits" | "snow" | "avalanche" | "wetGround">,
  avalanche: AvalancheDay | null,
  snow: MeasuredSnow | null = null,
): TourWeather | null {
  const places = [...tour.accessPoints.map((point) => ({ ...point, kind: "access-point" as const })), ...tour.points];
  // Only for activities the danger applies to.
  const bulletin = profile.avalanche ? avalanche : null;
  // The way from the lowest to the highest point crosses every elevation between them, so the
  // danger is matched over that span. Without any elevation it could be anywhere in the bands.
  const elevations = places.flatMap((place) => (place.elevationM === null ? [] : [place.elevationM]));
  const terrain = {
    fromM: elevations.length > 0 ? Math.min(...elevations) : -Infinity,
    toM: elevations.length > 0 ? Math.max(...elevations) : Infinity,
    aspects: tour.aspects,
  };
  const points = places.flatMap(({ id, kind, name, elevationM, forecastPage }): TourPoint[] => {
    const day = weather.points.get(id);
    if (!day) {
      return [];
    }
    const regionId = bulletin?.nodeRegions[id];
    const region = regionId === undefined ? undefined : bulletin?.regions[regionId];
    const danger = regionId !== undefined && region ? dangerAt(regionId, region, [terrain]) : null;
    return [{ kind, name, elevationM, forecastPage, day, danger, measured: measuredAt(id, snow) }];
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

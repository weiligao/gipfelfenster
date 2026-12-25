/**
 * A tour's weather on one day: the forecast at each of its access points, summits, passes and huts,
 * the avalanche danger there where a bulletin covers the day, the latest snow depth measured at a
 * station nearby (shown only, never rated), and its two ratings, weather and conditions.
 */
import type { ActivityProfile } from "../activities";
import type { AvalancheDay, PointDanger } from "../avalanche/bulletin";
import { rateConditions, type RatedConditions } from "../conditions/rating";
import type { Rated } from "../ratings";
import { provider, type MeasuredSnow, type StationSnow } from "../snow/stations";
import type { Sourced } from "../sourced";
import { AVALANCHE_SOURCE, MEASURED_SNOW_SOURCES } from "../tours/sources";
import type { RouteType } from "../tours/tour";
import type { ForecastPage, PointDay, WeatherPointDay } from "./day";
import { rateWeather, type RatedPoint, type WeatherCause } from "./rating";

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
export type TourPoint = WeatherPointDay & {
  danger: PointDanger | null;
  /** The latest snow depth at the waypoint's station; null without a station close enough. */
  measured: Sourced<StationSnow> | null;
};

/** A station near the route between its waypoints. */
export interface RouteStationSnow {
  station: Sourced<StationSnow>;
  /** Calculated: straight line to where the route passes at about the station's elevation. */
  distanceKm: number;
}

export interface TourWeather {
  /**
   * The tour's points with a forecast that day, each with the avalanche danger where a bulletin
   * covers it and the snow measured nearby.
   */
  points: TourPoint[];
  /** Snow measured along the route, where no waypoint shows it; never rated. */
  routeStations: RouteStationSnow[];
  /** The weather during the tour, along the route between its points too, rated by the activity's limits. */
  weather: Rated<WeatherCause>;
  /** The snow on the ground and the avalanche danger; null when no point has a snow depth. */
  conditions: RatedConditions | null;
  /** The bulletins of the warning regions the points lie in; null without one for the day. */
  avalanche: Sourced<RegionReport[]> | null;
}

interface WeatherPlaces {
  id: number;
  routeType: RouteType;
  /** The node IDs in the order one does the tour; null when not known. */
  waypointOrder: readonly number[] | null;
  accessPoints: readonly { id: number; name: string; elevationM: number | null; forecastPage: ForecastPage | null }[];
  points: readonly {
    id: number;
    kind: "summit" | "pass" | "hut" | "crag" | "waterfall";
    name: string;
    elevationM: number | null;
    forecastPage: ForecastPage | null;
  }[];
  /** Places along its line far from every waypoint: rated, but not among the points. */
  routePoints: readonly { id: number; km: number; elevationM: number | null }[];
}

/**
 * The places in the order one does the tour: along the source's line where it gives every
 * place one; otherwise the first access point, a round trip's other access points, the other
 * places from lowest to highest, and a traverse's other ends last.
 */
function inTourOrder(tour: WeatherPlaces) {
  // A tour can start or end at one of its points: listed once, as the hut or summit it is.
  const pointIds = new Set(tour.points.map(({ id }) => id));
  const access = tour.accessPoints
    .filter(({ id }) => !pointIds.has(id))
    .map((point) => ({ ...point, kind: "access-point" as const }));
  const places = [...access, ...tour.points];
  const order = tour.waypointOrder;
  if (order && places.every((place) => order.includes(place.id))) {
    return places.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }
  const [first, ...others] = access;
  const byElevation = [...tour.points].sort(
    (a, b) => (a.elevationM ?? Number.POSITIVE_INFINITY) - (b.elevationM ?? Number.POSITIVE_INFINITY),
  );
  const traverse = tour.routeType === "traverse";
  return [...(first ? [first] : []), ...(traverse ? [] : others), ...byElevation, ...(traverse ? others : [])];
}

function measured(key: string | undefined, snow: MeasuredSnow | null): Sourced<StationSnow> | null {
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

/** The stations along the tour's line that no waypoint shows, from low to high. */
function stationsOnRoute(legId: number, snow: MeasuredSnow | null): RouteStationSnow[] {
  return (snow?.legStations?.[String(legId)] ?? [])
    .flatMap(({ key, distanceKm }) => {
      const station = measured(key, snow);
      return station ? [{ station, distanceKm }] : [];
    })
    .sort((a, b) => a.station.value.elevationM - b.station.value.elevationM);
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
  profile: Pick<ActivityProfile, "weatherLimits" | "snow" | "avalanche" | "wetGround" | "coldSpell">,
  avalanche: AvalancheDay | null,
  snow: MeasuredSnow | null = null,
): TourWeather | null {
  const places = inTourOrder(tour);
  // Only for activities the danger applies to.
  const bulletin = profile.avalanche ? avalanche : null;
  // The measured snow is shown next to the forecast where the tour needs snow, nowhere else.
  const shown = profile.snow?.kind === "need" ? snow : null;
  const points = places.flatMap(({ id, kind, name, elevationM, forecastPage }): TourPoint[] => {
    const day = weather.points.get(id);
    if (!day) {
      return [];
    }
    const regionId = bulletin?.nodeRegions[id];
    const region = regionId === undefined ? undefined : bulletin?.regions[regionId];
    const danger: PointDanger | null =
      regionId !== undefined && region ? { regionId, level: region.level, subdivision: region.subdivision } : null;
    return [
      { kind, name, elevationM, forecastPage, day, danger, measured: measured(shown?.nodeStations[String(id)], shown) },
    ];
  });
  if (points.length === 0) {
    return null;
  }
  const highest = Math.max(...places.map(({ elevationM }) => elevationM ?? -Infinity));
  const alongRoute = tour.routePoints.flatMap(({ id, km, elevationM }): RatedPoint[] => {
    const day = weather.points.get(id);
    return day ? [{ kind: "route-point", name: String(km), elevationM, day }] : [];
  });
  const regionIds = [...new Set(points.flatMap((point) => (point.danger ? [point.danger.regionId] : [])))];
  const reports = bulletin ? regionIds.flatMap((id) => report(id, bulletin) ?? []) : [];
  return {
    points,
    routeStations: stationsOnRoute(tour.id, shown),
    weather: rateWeather([...points, ...alongRoute], profile.weatherLimits),
    // The route's top counts for the ground too when it has no name and so is no waypoint: most snow lies there.
    conditions: rateConditions(
      [
        ...points,
        ...alongRoute
          .filter(({ elevationM }) => (elevationM ?? -Infinity) > highest)
          .map((point) => ({ ...point, danger: null })),
      ],
      profile,
    ),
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

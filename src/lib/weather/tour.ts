/**
 * A tour's weather on one day: the forecast at each of its access points, summits, passes and huts,
 * the avalanche danger there where a bulletin covers the day, the latest snow depths measured at
 * stations near them (shown only, never rated), and its two ratings, weather and conditions.
 */
import { isOnSnow, ratesNothing, type ActivityProfile } from "../activities";
import type { AvalancheDay, PointDanger, RegionBulletin } from "../avalanche/bulletin";
import { rateConditions, type RatedConditions } from "../conditions/rating";
import type { Rated } from "../ratings";
import type { LinkSource, PlaceLinks } from "../places/links";
import { provider, type MeasuredSnow, type StationSnow } from "../snow/stations";
import type { Sourced } from "../sourced";
import { AVALANCHE_SOURCE, MEASURED_SNOW_SOURCES, PLACE_LINK_SOURCES } from "../tours/sources";
import type { RouteType } from "../tours/tour";
import type { ForecastPage, PointDay, WeatherPointDay } from "./day";
import { rateWeather, type WeatherCause } from "./rating";
import type { PointKind } from "../tours/waypoint-kinds";

/** One day's forecast at the weather points, by node id, and when it was computed. */
export interface WeatherDay {
  asOf: string;
  points: ReadonlyMap<number, PointDay>;
}

/** A warning region the tour's points lie in, for the link to its bulletin (SLF's PDF has the details). */
interface RegionReport extends Pick<RegionBulletin, "name" | "names"> {
  id: string;
}

/** A point of the tour with its forecast, its avalanche danger and the snow measured near it. */
export type TourPoint = WeatherPointDay & {
  danger: PointDanger | null;
  /** The stations this point is the nearest to, from low to high; shown only, never rated. */
  stations: Sourced<StationSnow>[];
  /** A hut's, inn's or lift's website, or a hut's page at the SAC; null for the others and without one. */
  link: Sourced<HutLink> | null;
};

/** Any place of the tour, also without a forecast for the day, for the table on its page. */
export type TourPlace = Omit<TourPoint, "day"> & { id: number; day: PointDay | null };

export interface HutLink {
  url: string;
  source: LinkSource;
}

/** The links run's data and when it was stored. */
export interface LinksData {
  data: PlaceLinks;
  asOf: string;
}

export interface TourWeather {
  /** The tour's points with a forecast that day, each with the avalanche danger where a bulletin covers it. */
  points: TourPoint[];
  /** The weather during the tour at its points, rated by the activity's limits. */
  weather: Rated<WeatherCause>;
  /** The snow on the ground and the avalanche danger; null when nothing can be rated (`rateConditions`). */
  conditions: RatedConditions | null;
  /** Where the conditions are never rated, the forecast snow depth at the point with the least, shown instead. */
  snowCm: number | null;
  /** The bulletins of the warning regions the points lie in; null without one for the day. */
  avalanche: Sourced<RegionReport[]> | null;
}

interface WeatherPlaces {
  id: number;
  routeType: RouteType;
  /** The node IDs in the order one does the tour; null when not known. */
  waypointOrder: readonly number[] | null;
  accessPoints: readonly {
    id: number;
    kind: PointKind | null;
    name: string;
    elevationM: number | null;
    forecastPage: ForecastPage | null;
  }[];
  points: readonly {
    id: number;
    kind: PointKind;
    name: string;
    elevationM: number | null;
    forecastPage: ForecastPage | null;
  }[];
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
    .map((point) => ({ ...point, kind: point.kind ?? ("access-point" as const) }));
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

/**
 * The elevation of the tour's lowest waypoint; null when it isn't known: a tour without a start (some of
 * Camptocamp's name only the summit), or a start without an elevation.
 */
function lowestElevation({ accessPoints, points }: WeatherPlaces): number | null {
  if (accessPoints.length === 0 || accessPoints.some(({ elevationM }) => elevationM === null)) {
    return null;
  }
  return Math.min(...[...accessPoints, ...points].flatMap(({ elevationM }) => elevationM ?? []));
}

/** A station's snow depth with its source. */
function measured(station: StationSnow): Sourced<StationSnow> {
  const source = MEASURED_SNOW_SOURCES[provider(station.network)];
  return {
    value: station,
    source: { name: source.name, url: source.url },
    license: source.license,
    asOf: station.measuredAt,
    method: "stated",
  };
}

/** The stations nearest to one of the tour's points, from low to high. */
function stationsAt(legId: number, nodeId: number, snow: MeasuredSnow): Sourced<StationSnow>[] {
  return (snow.legStations[String(legId)] ?? [])
    .flatMap(({ key, nodeId: nearest }) => {
      const station = nearest === nodeId ? snow.stations[key] : undefined;
      return station ? [measured(station)] : [];
    })
    .sort((a, b) => a.value.elevationM - b.value.elevationM);
}

/** The link under a node ID or a `stopKey`. */
export function linkOf(key: number | string, links: LinksData | null): Sourced<HutLink> | null {
  const link = links?.data[key];
  if (!links || !link) {
    return null;
  }
  const { url, source } = link;
  const { license, ...from } = PLACE_LINK_SOURCES[source];
  return { value: { url, source }, source: from, license, asOf: links.asOf, method: "stated" };
}

function report(id: string, avalanche: AvalancheDay): RegionReport | null {
  const region = avalanche.regions[id];
  if (!region) {
    return null;
  }
  return { id, name: region.name, ...(region.names && { names: region.names }) };
}

type Rules = Pick<ActivityProfile, "weatherLimits" | "snow" | "avalanche" | "wetGround" | "coldSpell">;

/** Every place of the tour in the order one does it, with what is known there that day. */
export function tourPlaces(
  tour: WeatherPlaces,
  weather: WeatherDay | null,
  profile: Rules,
  avalanche: AvalancheDay | null,
  snow: MeasuredSnow | null = null,
  links: LinksData | null = null,
): TourPlace[] {
  const bulletin = profile.avalanche ? avalanche : null;
  // Measured snow is shown on tours on snow, nowhere else.
  const measuredSnow = isOnSnow(profile) ? snow : null;
  return inTourOrder(tour).map(({ id, kind, name, elevationM, forecastPage }) => {
    const regionId = bulletin?.nodeRegions[id];
    const region = regionId === undefined ? undefined : bulletin?.regions[regionId];
    const danger: PointDanger | null =
      regionId !== undefined && region ? { regionId, level: region.level, subdivision: region.subdivision } : null;
    const stations = measuredSnow ? stationsAt(tour.id, id, measuredSnow) : [];
    const day = weather?.points.get(id) ?? null;
    return { id, kind, name, elevationM, forecastPage, day, danger, stations, link: linkOf(id, links) };
  });
}

function leastSnow(points: readonly TourPoint[]): number | null {
  const depths = points.flatMap(({ day }) => day.snowDepthCm ?? []);
  return depths.length > 0 ? Math.min(...depths) : null;
}

/** The tour's weather that day, or null when none of its points has a forecast. */
export function tourWeather(
  tour: WeatherPlaces,
  weather: WeatherDay,
  profile: Rules,
  avalanche: AvalancheDay | null,
  snow: MeasuredSnow | null = null,
  links: LinksData | null = null,
): TourWeather | null {
  // Only for activities the danger applies to.
  const bulletin = profile.avalanche ? avalanche : null;
  const points = tourPlaces(tour, weather, profile, avalanche, snow, links).flatMap(({ id: _id, day, ...place }) =>
    day ? [{ ...place, day }] : [],
  );
  if (points.length === 0) {
    return null;
  }
  const regionIds = [...new Set(points.flatMap((point) => (point.danger ? [point.danger.regionId] : [])))];
  const reports = bulletin ? regionIds.flatMap((id) => report(id, bulletin) ?? []) : [];
  return {
    points,
    weather: rateWeather(points, profile.weatherLimits),
    conditions: rateConditions(points, profile, lowestElevation(tour)),
    snowCm: ratesNothing(profile) ? leastSnow(points) : null,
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

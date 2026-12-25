import type { LonLat } from "../geo";
import type { Rating } from "../ratings";
import type { Report } from "../reports/recent";
import type { Sourced } from "../sourced";
import type { TourTravel } from "../travel/tour-day";
import type { TourWeather } from "../weather/tour";
import type { TourKind, UnknownEnd } from "./kind";
import type { Tour } from "./loaded";
import type { RouteType, TourActivity } from "./tour";

/** One tour in the result list. Unknown values are null. */
export interface TourSummary {
  id: number;
  activity: TourActivity;
  title: string;
  /** The tour at its primary source. */
  url: string;
  /** The site `url` is on. */
  site: string;
  /** Every page about the tour, the primary source's first. */
  sources: TourPage[];
  /** The SAC's other routes to the same target, the nearest start first. */
  moreRoutes: OtherRoute[];
  routeType: RouteType;
  grade: Sourced<{ label: string; original: string; rank: number }> | null;
  ascentM: Sourced<number> | null;
  descentM: Sourced<number> | null;
  highestPointM: Sourced<number> | null;
  kind: TourKind;
  /** In how many days it can be done. */
  days: number[];
  /** Whether a stop is near at least one of its starts and ends. */
  hasStop: boolean;
  /** Its starts and ends without a stop near them; the distance is in a straight line, in meters. */
  remoteEnds: { name: string; stopM: number | null }[];
  unknownEnd: UnknownEnd | null;
  /** The tour's travel that day; null without travel times for the date, a stop or a connection. */
  travel: TourTravel | null;
  /** The tour's weather that day; null without a forecast for the date or its points. */
  weather: Sourced<TourWeather> | null;
  /**
   * Its reports of the last days, newest first, each linked; the source links the route, whose
   * page lists all its reports. Null before the first reports run, and for a tour that isn't on
   * Camptocamp, where reports come from.
   */
  reports: Sourced<Report[]> | null;
}

/** A tour's page at one of its sources. */
export interface TourPage {
  site: string;
  url: string;
  /** Its title there; null when it is the tour's own. */
  title: string | null;
  /** Its grade there, if that differs. */
  grade: Sourced<string> | null;
  /** Whether the page may be only for members. */
  login: boolean;
}

/** Another tour of the list, as a link to it. */
export interface OtherRoute {
  id: number;
  /** The route alone, without its target. */
  title: string;
  ascentM: Sourced<number> | null;
  descentM: Sourced<number> | null;
  grade: Sourced<string> | null;
}

export interface TourResults {
  /** The numbers of days the activity's tours take, for the filter. */
  dayChoices: number[];
  /** Tours matching the search. */
  total: number;
  /** All tours of the chosen activity, with or without the filters. */
  available: number;
  /** The page shown, from 1: the one asked for, or the last if there are fewer. */
  page: number;
  /** Pages of PAGE_SIZE tours the results fill (at least 1). */
  pages: number;
  /** The tours on this page. */
  tours: TourSummary[];
}

/** One matching tour as a marker on the map. */
export interface TourMarker {
  id: number;
  title: string;
  /** Its highest waypoint, or its first access point when it has no other. */
  position: LonLat;
  /** Null without a forecast for the day, or when nothing is known to rate. */
  weather: Rating | null;
  conditions: Rating | null;
}

/** Where a tour goes, to draw it on the map. */
export interface TourGeometry {
  /** Its line from start to end, as GeoJSON coordinates; null when the source has none. */
  line: [lon: number, lat: number][] | null;
  /** Its access points and its summits, passes, huts, crags and waterfalls. */
  waypoints: {
    name: string;
    kind: "access-point" | Tour["points"][number]["kind"];
    elevationM: number | null;
    position: LonLat;
  }[];
}

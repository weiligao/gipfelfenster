import type { LonLat } from "../geo";
import type { Rating } from "../ratings";
import type { ShownReport } from "../reports/recent";
import type { Sourced } from "../sourced";
import type { TourTravel } from "../travel/tour-day";
import type { TourWeather } from "../weather/tour";
import type { TourKind, UnknownEnd } from "./kind";
import type { Tour } from "./loaded";
import type { RouteType, TourActivity } from "./tour";

/** The variants listed with a tour before one asks for all; the map has a color for each (`ROUTE_COLORS`). */
export const MAX_OTHER_ROUTES = 6;

/** One tour in the result list. Unknown values are null. */
export interface TourSummary {
  id: number;
  activity: TourActivity;
  title: string;
  /** The tour at its primary source. */
  url: string;
  /** The site `url` is on. */
  site: string;
  /** Entries at other sources that are, by their line, the same tour. */
  similar: SimilarTour[];
  /**
   * Its variants: other routes to the same target or along most of the same way; for a climb, others at the same place.
   * In a list of tours the first `MAX_OTHER_ROUTES`, as a crag can have 40; all when one tour is asked for.
   */
  moreRoutes: OtherRoute[];
  /** How many there are in all. */
  moreRoutesTotal: number;
  routeType: RouteType;
  grade: Sourced<{ label: string; original: string; rank: number }> | null;
  ascentM: Sourced<number> | null;
  descentM: Sourced<number> | null;
  highestPointM: Sourced<number> | null;
  kind: TourKind;
  /** In how many days it can be done. */
  days: number[];
  /** Its starts and ends without a stop near them; the distance is in a straight line, in meters. */
  remoteEnds: { name: string; stopM: number | null }[];
  unknownEnd: UnknownEnd | null;
  /** The tour's travel that day; null without travel times for the date, a stop at both ends or a connection. */
  travel: TourTravel | null;
  /** The tour's weather that day; null without a forecast for the date or its points. */
  weather: Sourced<TourWeather> | null;
  /**
   * Its reports of the last days, newest first, each linked; the source links the route, whose
   * page lists all its reports. Null before the first reports run, and for a tour that isn't on
   * Camptocamp, where reports come from.
   */
  reports: Sourced<ShownReport[]> | null;
}

/**
 * Another source's entry of a tour. Called similar, not the same: that is worked out from the lines, and
 * the source doesn't say so.
 */
export interface SimilarTour {
  site: string;
  url: string;
  title: string;
  /** Its grade there, if that differs. */
  grade: Sourced<string> | null;
}

/** Another tour of the list, as a link to it. */
export interface OtherRoute {
  id: number;
  /** Without the target, if both have the same. */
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

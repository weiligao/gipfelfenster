import type { LonLat } from "../geo";
import type { Rating } from "../ratings";
import type { Report } from "../reports/recent";
import type { Sourced } from "../sourced";
import type { TourTravel } from "../travel/tour-day";
import type { TourWeather } from "../weather/tour";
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
  /** The same tour elsewhere, with its grade there if that differs. */
  alsoAt: { title: string; url: string; site: string; grade: Sourced<string> | null }[];
  routeType: RouteType;
  grade: Sourced<{ label: string; original: string; rank: number }> | null;
  ascentM: Sourced<number> | null;
  descentM: Sourced<number> | null;
  highestPointM: Sourced<number> | null;
  /** The tour's travel that day; null without travel times for the date. */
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

export interface TourResults {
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
  /** Its access points and its summits, passes, huts, crags, waterfalls and high points. */
  waypoints: {
    name: string;
    kind: "access-point" | Tour["points"][number]["kind"];
    elevationM: number | null;
    position: LonLat;
  }[];
}

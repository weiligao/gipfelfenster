import type { LonLat } from "../geo";
import type { TourClosure } from "../notices/closures";
import type { TourFiring } from "../notices/firing";
import type { Rating } from "../ratings";
import type { ShownReport } from "../reports/recent";
import type { SkiStyle } from "../ski-styles";
import type { Sourced } from "../sourced";
import type { OneWay, TourTravel } from "../travel/tour-day";
import type { HutLink, TourPlace, TourWeather } from "../weather/tour";
import type { UnknownEnd } from "./ends";
import type { ClimbNote } from "./climb-from";
import type { Tour } from "./loaded";
import type { TourSource } from "./sources";
import type { ShownTitle } from "./titles";
import type { TourActivity } from "./tour";
import type { TravelStop } from "../travel/stop";
import type { StopWalk } from "../walks/to-stop";

/** What can leave a tour out: a filter, or that the visitor hides it. "connection": no stop at its start or end, or no connection that day. */
export type LeftOutBy =
  | "weather"
  | "conditions"
  | "travel"
  | "connection"
  | "grade"
  | "barrierFree"
  | "skiStyle"
  | "ascent"
  | "descent"
  | "distance"
  | "reports"
  | "closed"
  | "hidden";

/** One tour in the result list. Unknown values are null. */
export interface TourSummary {
  id: number;
  /** The filters it doesn't pass, only where it is searched by name; empty for a tour that fits. */
  leftOutBy: LeftOutBy[];
  activity: TourActivity;
  /** In the visitor's language if its source has one, else in the one it is listed with. */
  title: string;
  /** The title's language. */
  lang: string;
  /** The tour at its primary source. */
  url: string;
  /** The site `url` is on. */
  site: string;
  /** Its primary source, and when the record was read there (ISO): what a tour without any value is credited with. */
  source: TourSource;
  readAt: string;
  /** Its pages at other sources, whose entries are by their line the same tour. */
  similar: SimilarTour[];
  /** A climb: the page on Camptocamp that describes the way to its crag. */
  approachUrl: string | null;
  /** Whether a source has its route as a line. */
  hasLine: boolean;
  grade: Sourced<{ label: string; original: string; rank: number }> | null;
  ascentM: Sourced<number> | null;
  descentM: Sourced<number> | null;
  /** Its length, where its source states one. */
  distanceKm: Sourced<number> | null;
  /** The styles a cross-country trail is groomed for; null when unknown, and for every other tour. */
  skiStyles: Sourced<SkiStyle[]> | null;
  /** Set when the ascent is counted from elsewhere than its start. */
  climbNote: Sourced<ClimbNote> | null;
  /** Where it leads (`shownTarget`); null for a loop without one place its title or waypoints single out. */
  target: Sourced<{ name: string; elevationM: number | null }> | null;
  /** Shown only where there is no target. */
  highestPointM: Sourced<number> | null;
  /** Its starts and ends without a stop near them. */
  remoteEnds: RemoteEnd[];
  unknownEnd: UnknownEnd | null;
  /** The tour's travel that day; null without travel times for the date, a stop at both ends or a connection. */
  travel: TourTravel | null;
  /** The tour's weather that day; null without a forecast for the date or its points. */
  weather: Sourced<TourWeather> | null;
  /**
   * The closures on it that day, along the tour; they change neither a rating nor the list. Null where none are looked for
   * (`closuresOn` in src/lib/activities.ts), and before the first closures run.
   */
  closures: Sourced<TourClosure[]> | null;
  /** The firing that day in the danger zones it leads through; it changes nothing either. Null before the first run. */
  firing: Sourced<TourFiring> | null;
  /**
   * Its last reports, newest first, each linked; the source links the route, whose
   * page lists all its reports. Null before the first reports run, and for a tour that isn't on
   * Camptocamp, where reports come from.
   */
  reports: Sourced<ShownReport[]> | null;
  /** Whether it has more than those: `/api/tours/<id>/reports` has all. */
  moreReports: boolean;
}

/** A tour asked for on its own. */
export interface TourWithRoutes extends TourSummary {
  /** Its variants: other routes to the same target or along most of the same way; for a climb, others at the same place. */
  moreRoutes: Variant[];
  /** The IDs of all of them and its own, the same for each of them (variant-group.ts). */
  group: number[];
}

/**
 * Another source's page of a tour. Called similar, not the same: that is worked out from the lines, and
 * the source doesn't say so.
 */
export interface SimilarTour {
  site: string;
  url: string;
  title: string;
  lang: string;
}

/** Another tour of the list, as a link to it. */
export interface OtherRoute {
  id: number;
  /** Without the target, if both have the same. */
  title: string;
  lang: string;
  /** The site its own page is on. */
  site: string;
  source: TourSource;
  readAt: string;
  ascentM: Sourced<number> | null;
  descentM: Sourced<number> | null;
  /** Set when the ascent is counted from elsewhere than its start. */
  climbNote: Sourced<ClimbNote> | null;
  grade: Sourced<string> | null;
}

/** A variant or a stage with its values for the day, to compare it: of the weather only what a row shows, not every waypoint's values. */
export interface Variant extends OtherRoute, Pick<TourSummary, "activity" | "remoteEnds" | "unknownEnd"> {
  travel: Pick<TourTravel, "minutes"> | null;
  weather: Sourced<Pick<TourWeather, "weather" | "conditions" | "snowCm">> | null;
}

/** The tours one can do right before and after a tour (stages.ts). */
export interface TourStages {
  previous: Variant[];
  next: Variant[];
}

/** A start or end without travel times. */
export interface RemoteEnd {
  name: string;
  /** The stop there that the timetable data lacks. */
  untimed: TravelStop | null;
  /** That stop's website, where it is a lift's. */
  website: Sourced<HutLink> | null;
}

/** The way to where one starts, or home from where one ends: a journey, or why there is none. */
export interface TripHalf {
  /** YYYY-MM-DD. */
  date: string;
  /** The access point where one starts or ends; null when it isn't known. */
  placeId: number | null;
  travel: OneWay | null;
  /** The stop there; null without one that has a timetable. */
  stop: TravelStop | null;
  /** The walk between that stop, or the journey's, and the place; null where the stop is right there, or it isn't known. */
  walk: Sourced<StopWalk> | null;
  /** Sunrise where one starts, sunset where one ends, in minutes after midnight; null when the place isn't known. */
  sun: Sourced<number> | null;
  /** The place without a stop near it; null when the stop isn't the reason. */
  remote: RemoteEnd | null;
  /** The page of the tour that starts or ends there, for how to get there. */
  page: Pick<TourSummary, "url" | "site">;
  /** Whether there are travel times for the date. */
  hasTimes: boolean;
}

/** A place of a tour, for its page. */
export type Waypoint = TourPlace & {
  /** The stop right there. */
  stop: TravelStop | null;
  /** The way home from there, for who cuts the tour short; null without one that day. */
  home: OneWay | null;
};

/** A tour the visitor hides, to show it again. */
export interface HiddenTour extends ShownTitle {
  id: number;
}

export interface TourResults {
  /** Tours listed: those that fit and, in a search by name, the others with that name after them. */
  total: number;
  /** All tours of the chosen activity, with or without the filters, but not those the visitor hides. */
  available: number;
  /** Those the visitor hides, whatever the filters say, by title. */
  hidden: HiddenTour[];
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
  /** False for a tour found by name that the filters leave out. */
  fits: boolean;
}

/** Where a tour goes, to draw it on the map. */
export interface TourGeometry {
  /** Its line from start to end, as GeoJSON coordinates; null when the source has none. */
  line: [lon: number, lat: number][] | null;
  /** Its access points and its summits, passes, huts, crags and waterfalls. */
  waypoints: {
    name: string;
    /** Whether the tour starts there, ends there or both; null on the way, or when it isn't known which. */
    end: "start" | "end" | "both" | null;
    kind: "access-point" | Tour["points"][number]["kind"];
    elevationM: number | null;
    position: LonLat;
  }[];
}

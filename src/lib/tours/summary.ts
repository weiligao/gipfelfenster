import type { LonLat } from "../geo";
import type { TourClosure } from "../notices/closures";
import type { TourFiring } from "../notices/firing";
import type { Rating } from "../ratings";
import type { ShownReport } from "../reports/recent";
import type { Sourced } from "../sourced";
import type { OneWay, TourTravel } from "../travel/tour-day";
import type { HutLink, TourWeather } from "../weather/tour";
import type { UnknownEnd } from "./ends";
import type { ClimbNote } from "./climb-from";
import type { StageRef } from "./combined";
import type { Tour } from "./loaded";
import type { Connection } from "./stages";
import type { TourSource } from "./sources";
import type { TourActivity } from "./tour";
import type { StageWay } from "./uses";
import type { TravelStop } from "../travel/stop";

/** The variants listed with a stage of a tour put together. */
export const MAX_OTHER_ROUTES = 6;

/** The filters that can leave a tour out. "connection" is a day without one between stops that exist. */
export type LeftOutBy =
  "weather" | "conditions" | "travel" | "connection" | "stops" | "grade" | "ascent" | "descent" | "reports" | "check";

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
  /** With stops at both ends but no travel that day: the way there and back each on its own, one of which may exist. */
  noConnection: Record<"out" | "back", TripHalf> | null;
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

/** A variant with its values for the day, to compare it: of the weather only the ratings, not every waypoint's values. */
export interface Variant extends OtherRoute, Pick<TourSummary, "activity" | "remoteEnds" | "unknownEnd"> {
  travel: Pick<TourTravel, "minutes"> | null;
  weather: Sourced<Pick<TourWeather, "weather" | "conditions">> | null;
}

/** The tours one can do right before or after a tour (stages.ts). */
export interface TourStages {
  connections: { relation: Connection["relation"]; place: string; routes: OtherRoute[] }[];
  /** The signposted routes it is a stage of. */
  series: {
    name: string;
    previous: NextStage | null;
    next: NextStage | null;
    /** All of them in order, this one included; a stage with another way in each direction twice. */
    stages: { id: number; number: number; title: string }[];
  }[];
}

interface NextStage {
  route: OtherRoute;
  variants: OtherRoute[];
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
  travel: OneWay | null;
  /** The stop there; null without one that has a timetable. */
  stop: TravelStop | null;
  /** The place without a stop near it; null when the stop isn't the reason. */
  remote: RemoteEnd | null;
  /** The page of the tour that starts or ends there, for how to get there. */
  page: Pick<TourSummary, "url" | "site">;
  /** Whether the place is known. */
  isKnown: boolean;
  /** Whether there are travel times for the date. */
  hasTimes: boolean;
}

/** One stage of a tour put together (combined.ts). */
interface CombinedStage {
  tour: Omit<TourSummary, "leftOutBy" | "travel" | "noConnection" | "reports" | "moreReports" | "kind">;
  /** Counted from 0, and its date. */
  day: number;
  date: string;
  way: StageWay;
  /** As it is done here, in meters: only the way up has no descent. */
  ascentM: number | null;
  descentM: number | null;
  /** Whether there is a forecast for the date. */
  withWeather: boolean;
  /** Where the stage before ends, if that is another place than where this one starts. */
  gap: { from: string; to: string } | null;
  /** What to do instead. */
  variants: OtherRoute[];
}

export interface CombinedTour {
  /** Those that exist, in order. */
  refs: StageRef[];
  stages: CombinedStage[];
  ascentM: number | null;
  descentM: number | null;
  out: TripHalf;
  back: TripHalf;
  /** What can come before the first stage and after the last. */
  open: TourStages;
}

export interface TourResults {
  /** Tours listed: those that fit and, in a search by name, the others with that name after them. */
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

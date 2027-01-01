import "server-only";
import { sql } from "drizzle-orm";
import type { AvalancheDay } from "@/lib/avalanche/bulletin";
import type { RegionShape } from "@/lib/avalanche/regions";
import { GRADE_SCALES } from "@/lib/grades";
import { SKI_STYLES } from "@/lib/ski-styles";
import type { RecentReports, RouteReport } from "@/lib/reports/recent";
import { NAMED_KINDS, POINT_KINDS } from "@/lib/tours/waypoint-kinds";
import type { TrailClosures } from "@/lib/notices/closures";
import type { FiringNotices } from "@/lib/notices/firing";
import type { WildlifeNotices } from "@/lib/notices/wildlife";
import type { PlaceLinks } from "@/lib/places/links";
import type { MeasuredSnow } from "@/lib/snow/stations";
import type { LinePoint } from "@/lib/tours/line";
import type { HutAbroad } from "@/lib/sources/openstreetmap/huts-abroad";
import { TOUR_SOURCES, type TourSource } from "@/lib/tours/sources";
import type { SurfaceKm } from "@/lib/tours/surface";
import type { Titles } from "@/lib/tours/titles";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import type { DayPart, WeatherLayer } from "@/lib/weather/maps";
import {
  boolean,
  customType,
  date,
  geometry,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  unique,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * Database schema (Neon Postgres with PostGIS). Change it here, then run
 * `npm run db:generate` and commit the SQL it writes to `drizzle/` (plain
 * `drizzle-kit generate` fails: this file imports `server-only`).
 * Positions are WGS84 points (SRID 4326, x = longitude, y = latitude); cast to
 * `geography` for distances in meters.
 */

const SOURCES = Object.keys(TOUR_SOURCES) as [TourSource, ...TourSource[]];
const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const position = geometry("position", { type: "point", mode: "xy", srid: 4326 });
/** A line in WGS84 with elevations; Drizzle's `geometry` writes only points. Read it with ST_AsGeoJSON. */
const lineStringZ = customType<{ data: LinePoint[]; driverData: string }>({
  dataType: () => "geometry(LineStringZ, 4326)",
  toDriver: (line) =>
    `SRID=4326;LINESTRING Z(${line.map(({ lon, lat, elevationM }) => `${lon} ${lat} ${elevationM ?? 0}`).join(",")})`,
});
/** Binary data; Drizzle has no built-in `bytea` column. */
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => "bytea" });

/**
 * Public transport stops from the Swiss GTFS feed (`stops.txt`), and those of the Federal Office of Transport's list
 * that the feed lacks; replaced on each import.
 */
export const stops = pgTable(
  "stops",
  {
    /** GTFS `stop_id` of the stop or station. */
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    position: position.notNull(),
    /** From the Federal Office of Transport's list; null for a stop it lacks. */
    elevationM: integer("elevation_m"),
    /** False for a stop the feed lacks: there are no travel times to it. */
    hasTimetable: boolean("has_timetable").notNull().default(true),
    updatedAt,
  },
  (t) => [index("stops_position_idx").using("gist", t.position)],
);

/**
 * Raw records, one per document and source. `payload` keeps the document's own facts
 * and its linked waypoints only: outings, images and every author or user field are
 * dropped before storing (personal data; outings are CC BY-NC-ND, link only).
 * The import compares `version` with the source's list to fetch only what changed;
 * records that leave the list are marked withdrawn, never deleted. Routes that aren't
 * day tours stay here for later use.
 */
export const sourceRecords = pgTable(
  "source_records",
  {
    source: text("source", { enum: SOURCES }).notNull(),
    /** Document type at the source, e.g. "route" or "waypoint". */
    kind: text("kind").notNull(),
    externalId: text("external_id").notNull(),
    version: integer("version").notNull(),
    payload: jsonb("payload").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.source, t.kind, t.externalId] })],
);

/** Places tours start, end or pass: access points, and the waypoints between them. */
export const nodes = pgTable(
  "nodes",
  {
    id: serial("id").primaryKey(),
    kind: text("kind", {
      enum: ["access-point", ...POINT_KINDS],
    }).notNull(),
    name: text("name").notNull(),
    elevationM: integer("elevation_m"),
    position: position.notNull(),
    source: text("source", { enum: SOURCES }).notNull(),
    externalId: text("external_id").notNull(),
    /** The stop with a timetable that serves it (`assignStops` in src/server/tours/store.ts), null without one. */
    stopId: text("stop_id").references(() => stops.id, { onDelete: "set null" }),
    /** The stops to try, the shortest walk first, on a day without a connection there (`MAX_NEXT_STOPS`, `MAX_NEXT_STOP_DISTANCE_M`). */
    nextStopIds: text("next_stop_ids").array().notNull().default([]),
    /** Straight-line distance to that stop. */
    stopDistanceM: integer("stop_distance_m"),
    /** Straight-line distance to the nearest stop, however far. */
    nearestStopM: integer("nearest_stop_m"),
    /** Nearest stop without a timetable that would serve a tour starting or ending here, null if there is none. */
    untimedStopId: text("untimed_stop_id").references(() => stops.id, { onDelete: "set null" }),
    /** Access points: the kind of place there, if swisstopo names one; a hut or summit without a stop makes the tour a stage. */
    placeKind: text("place_kind", { enum: NAMED_KINDS }),
    /** Access points: the nearest locality (swisstopo's directory), e.g. "Andermatt". */
    localityName: text("locality_name"),
    /** Its MeteoSwiss local forecast page, e.g. "andermatt/6490" (src/lib/sources/meteoswiss/forecast-page.ts). */
    forecastPlace: text("forecast_place"),
    /** Whether MeteoSwiss has that page; null until checked. */
    forecastPageExists: boolean("forecast_page_exists"),
    /** When the page was last checked. */
    forecastPageCheckedAt: timestamp("forecast_page_checked_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    unique("nodes_source_external_id_key").on(t.source, t.externalId),
    index("nodes_position_idx").using("gist", t.position),
  ],
);

/**
 * The walks between a start or end and the timed stops around it, along swisstopo's paths (src/lib/walks/network.ts),
 * from the place to the stop: on the way back, ascent and descent swap. None where no path leads there.
 * `meta.stop_walks` holds what they were computed from.
 */
export const stopWalks = pgTable(
  "stop_walks",
  {
    nodeId: integer("node_id")
      .notNull()
      .references(() => nodes.id, { onDelete: "cascade" }),
    stopId: text("stop_id")
      .notNull()
      .references(() => stops.id, { onDelete: "cascade" }),
    distanceM: integer("distance_m").notNull(),
    ascentM: integer("ascent_m").notNull(),
    descentM: integer("descent_m").notNull(),
    /** Only to compare walks, never shown: the average of both directions. */
    minutes: smallint("minutes").notNull(),
  },
  (t) => [primaryKey({ columns: [t.nodeId, t.stopId] })],
);

/**
 * A route segment for one activity. Now only whole day tours
 * (`kind` = "day-tour"); approaches and summit routes for hut tours come later.
 * Values follow `ImportedLeg` in src/lib/tours/imported.ts; the source records it comes from
 * are in `leg_links`, and the as-of time of each value is the record's `fetched_at`.
 */
export const legs = pgTable(
  "legs",
  {
    id: serial("id").primaryKey(),
    source: text("source", { enum: SOURCES }).notNull(),
    externalId: text("external_id").notNull(),
    kind: text("kind", { enum: ["day-tour"] }).notNull(),
    activity: text("activity", { enum: TOUR_ACTIVITIES }).notNull(),
    title: text("title").notNull(),
    lang: text("lang").notNull(),
    /** Its source's titles in other languages; null without any. `title` stays the one the ends, stages and variants are read from. */
    titles: jsonb("titles").$type<Titles>(),
    url: text("url").notNull(),
    /** A climb: its source's page on the way to the crag, when that is an entry of its own. */
    approachUrl: text("approach_url"),
    routeType: text("route_type", { enum: ["round-trip", "traverse"] }).notNull(),
    /** A traverse only from the first waypoint of `waypoint_order` to the last. */
    oneWay: boolean("one_way").notNull().default(false),
    ascentM: integer("ascent_m"),
    descentM: integer("descent_m"),
    highestPointM: integer("highest_point_m"),
    /** Where the ascent is counted from, if that isn't each of its starts, and whether with a lift; null where not known. */
    climbFromM: integer("climb_from_m"),
    climbFromName: text("climb_from_name"),
    climbWithLift: boolean("climb_with_lift"),
    /** As the source states them, for the tour's page only: up to the target, and down from it. */
    ascentMin: integer("ascent_min"),
    descentMin: integer("descent_min"),
    /** From the start to the end on foot, and in the other direction. */
    walkingMin: integer("walking_min"),
    walkingBackMin: integer("walking_back_min"),
    /** The length of the route from its start to its end. */
    distanceKm: real("distance_km"),
    /** Its kilometers on each surface, calculated from ASTRA's network; null for the other sources. */
    surface: jsonb("surface").$type<SurfaceKm>(),
    aspects: text("aspects")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** The styles a cross-country trail is groomed for; empty when unknown, and for the other tours. */
    skiStyles: text("ski_styles", { enum: SKI_STYLES })
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Grade as shown (e.g. "WS+", "WT2"), the source's original, and a rank for filtering. */
    gradeScale: text("grade_scale", { enum: GRADE_SCALES }),
    gradeLabel: text("grade_label"),
    gradeOriginal: text("grade_original"),
    gradeRank: real("grade_rank"),
    /**
     * Its access points' and points' nodes in the order one does the tour, and how that was
     * found: along the source's line, or estimated by distance. Null when neither works (then
     * the waypoint table orders them by elevation).
     */
    waypointOrder: integer("waypoint_order").array(),
    waypointOrderMethod: text("waypoint_order_method", { enum: ["line", "distance"] }),
    /** The leg listed in place of this one, because it is the same tour (`src/server/tours/merge.ts`). */
    sameAs: integer("same_as").references((): AnyPgColumn => legs.id, { onDelete: "set null" }),
    /** The IDs of the listed legs that share most of the way with this one; worked out with `same_as`. */
    variants: integer("variants")
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
    createdAt,
    updatedAt,
  },
  (t) => [
    unique("legs_source_external_id_activity_key").on(t.source, t.externalId, t.activity),
    index("legs_activity_grade_rank_idx").on(t.activity, t.gradeRank),
    index("legs_same_as_idx").on(t.sameAs),
  ],
);

/**
 * The source records a leg comes from, each with the leg's page there. One per leg: the same
 * tour from another source is a leg of its own, which points to this one (`legs.same_as`).
 * `legs.source` and `legs.external_id` are kept until a later migration drops them.
 */
export const legLinks = pgTable(
  "leg_links",
  {
    legId: integer("leg_id")
      .notNull()
      .references(() => legs.id, { onDelete: "cascade" }),
    source: text("source", { enum: SOURCES }).notNull(),
    /** The record in `source_records`: its kind and ID. */
    kind: text("kind").notNull(),
    externalId: text("external_id").notNull(),
    url: text("url").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.legId, t.source, t.kind, t.externalId] }),
    index("leg_links_record_idx").on(t.source, t.kind, t.externalId),
  ],
);

/**
 * A leg's line from each source that has one, simplified to a few meters (`simplifyLine` in
 * src/lib/tours/line.ts). Without elevations (`has_elevation` false) every elevation is 0.
 */
export const legLines = pgTable(
  "leg_lines",
  {
    legId: integer("leg_id")
      .notNull()
      .references(() => legs.id, { onDelete: "cascade" }),
    source: text("source", { enum: SOURCES }).notNull(),
    line: lineStringZ("line").notNull(),
    hasElevation: boolean("has_elevation").notNull(),
  },
  (t) => [primaryKey({ columns: [t.legId, t.source] })],
);

/**
 * Where a leg can start and end. Round trip: each access point is a possible start,
 * and the tour ends where it started. Traverse: its ends; travel times are worked out
 * for both directions.
 */
export const legAccessPoints = pgTable(
  "leg_access_points",
  {
    legId: integer("leg_id")
      .notNull()
      .references(() => legs.id, { onDelete: "cascade" }),
    nodeId: integer("node_id")
      .notNull()
      .references(() => nodes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.legId, t.nodeId] }), index("leg_access_points_node_id_idx").on(t.nodeId)],
);

/** The summits, passes and huts of a leg, where the weather is checked besides its access points. */
export const legPoints = pgTable(
  "leg_points",
  {
    legId: integer("leg_id")
      .notNull()
      .references(() => legs.id, { onDelete: "cascade" }),
    nodeId: integer("node_id")
      .notNull()
      .references(() => nodes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.legId, t.nodeId] }), index("leg_points_node_id_idx").on(t.nodeId)],
);

/** What the UI calls a tour: one or more legs over one or more days. A day tour has one leg. */
export const itineraries = pgTable("itineraries", {
  id: serial("id").primaryKey(),
  activity: text("activity", { enum: TOUR_ACTIVITIES }).notNull(),
  days: smallint("days").notNull().default(1),
  createdAt,
  updatedAt,
});

export const itineraryLegs = pgTable(
  "itinerary_legs",
  {
    itineraryId: integer("itinerary_id")
      .notNull()
      .references(() => itineraries.id, { onDelete: "cascade" }),
    /** Order of the leg in the itinerary, from 1. */
    position: smallint("position").notNull(),
    /** Day of the itinerary, from 1. */
    day: smallint("day").notNull().default(1),
    legId: integer("leg_id")
      .notNull()
      .references(() => legs.id, { onDelete: "cascade" }),
    /** The hut where the night after this leg is spent (hut tours, later). */
    overnightNodeId: integer("overnight_node_id").references(() => nodes.id, { onDelete: "set null" }),
  },
  (t) => [primaryKey({ columns: [t.itineraryId, t.position] }), index("itinerary_legs_leg_id_idx").on(t.legId)],
);

/**
 * Travel times from an origin to every stop where a tour starts or ends (`out`) and back
 * (`back`), for one date: the journeys per stop in the binary form of `src/lib/travel/rows.ts`.
 * Written every night under a new version; `meta.travel` names the version in use. A row is
 * valid from `version` through `last_version`, so a day that didn't change can serve several
 * versions without being stored again.
 */
export const travelRows = pgTable(
  "travel_rows",
  {
    /** Swiss stop number of the origin; empty for the day's catchments. */
    origin: text("origin").notNull(),
    serviceDate: date("service_date").notNull(),
    /**
     * To and from the trailheads; "to-hub"/"from-hub": legs between a hub and the stops of
     * its catchment; "catchments": every stop's hubs that day (`src/server/travel/catchments.ts`);
     * "bike-…": the same with a bike (`src/lib/travel/bike-rows.ts`).
     */
    direction: text("direction", {
      enum: [
        "out",
        "back",
        "to-hub",
        "from-hub",
        "catchments",
        "bike-out",
        "bike-back",
        "bike-to-hub",
        "bike-from-hub",
      ],
    }).notNull(),
    /** The first version the row belongs to. */
    version: integer("version").notNull(),
    /** The last version the row belongs to. */
    lastVersion: integer("last_version").notNull(),
    /** Hash of everything the row was computed from (`src/server/travel/inputs.ts`); null for rows written without one. */
    inputHash: text("input_hash"),
    data: bytea("data").notNull(),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.version, t.origin, t.serviceDate, t.direction] })],
);

/**
 * The forecast per weather point and day, under a version like `travel_rows`: one row per
 * date and weather window (`src/lib/activities.ts`), with node id → the day's values in
 * their stored form (`packPointDay` in src/lib/weather/day.ts). `meta.weather` names the
 * version in use.
 */
export const weatherDays = pgTable(
  "weather_days",
  {
    version: integer("version").notNull(),
    day: date("day").notNull(),
    /** "8-12-16": the window's start, split and end hours. */
    window: text("window").notNull(),
    data: jsonb("data").$type<Record<string, (number | null)[]>>().notNull(),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.version, t.day, t.window] })],
);

/**
 * The forecast as pictures over the map, under the version of `weather_days`: a PNG per date, part
 * of the day and layer (`src/lib/weather/maps.ts`).
 */
export const weatherMaps = pgTable(
  "weather_maps",
  {
    version: integer("version").notNull(),
    day: date("day").notNull(),
    /** Named before there were pictures of a whole day. */
    part: text("half").$type<DayPart>().notNull(),
    layer: text("layer").$type<WeatherLayer>().notNull(),
    data: bytea("data").notNull(),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.version, t.day, t.part, t.layer] })],
);

/**
 * The avalanche bulletin per day, under a version like `weather_days`: the day's bulletin per
 * warning region and each weather point's region (`AvalancheDay` in src/lib/avalanche/bulletin.ts).
 * `meta.avalanche` names the version in use.
 */
export const avalancheDays = pgTable(
  "avalanche_days",
  {
    version: integer("version").notNull(),
    day: date("day").notNull(),
    data: jsonb("data").$type<AvalancheDay>().notNull(),
    /** Every warning region's outline, for the map alone; null in rows from before it had them. */
    shapes: jsonb("shapes").$type<readonly RegionShape[]>(),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.version, t.day] })],
);

/**
 * Measured snow per run, under a version like `avalanche_days`: each used station's latest snow
 * depth and each ski and snowshoe tour's stations (`MeasuredSnow` in src/lib/snow/stations.ts).
 * `meta.snow` names the version in use.
 */
export const snowMeasurements = pgTable("snow_measurements", {
  version: integer("version").primaryKey(),
  data: jsonb("data").$type<MeasuredSnow>().notNull(),
  createdAt,
});

/**
 * Trail closures per run, under a version like `snow_measurements`: ASTRA's closed stretches that a tour runs along, and
 * each tour's (`TrailClosures` in src/lib/notices/closures.ts). `meta.closures` names the version in use.
 */
export const trailClosures = pgTable("trail_closures", {
  version: integer("version").primaryKey(),
  data: jsonb("data").$type<TrailClosures>().notNull(),
  createdAt,
});

/**
 * Firing notices per run, under a version like `trail_closures`: the army's danger zones that a tour leads through, with
 * their days with firing, and each tour's zones (`FiringNotices` in src/lib/notices/firing.ts). `meta.firing` names the
 * version in use.
 */
export const firingNotices = pgTable("firing_notices", {
  version: integer("version").primaryKey(),
  data: jsonb("data").$type<FiringNotices>().notNull(),
  createdAt,
});

/**
 * Wildlife zones per run, under a version like `trail_closures`: the rest zones and game reserves that a tour on snow
 * leads through, and each tour's (`WildlifeNotices` in src/lib/notices/wildlife.ts). `meta.wildlife` names the version
 * in use.
 */
export const wildlifeZones = pgTable("wildlife_zones", {
  version: integer("version").primaryKey(),
  data: jsonb("data").$type<WildlifeNotices>().notNull(),
  createdAt,
});

/**
 * The websites of huts, inns and lifts per run, under a version like `trail_closures`: each place's link by node ID
 * or stop (`PlaceLinks` in src/lib/places/links.ts). `meta.links` names the version in use.
 */
export const placeLinks = pgTable("place_links", {
  version: integer("version").primaryKey(),
  data: jsonb("data").$type<PlaceLinks>().notNull(),
  createdAt,
});

/**
 * The mountain huts beyond the border per run, under a version like `trail_closures`, for the tour imports.
 * `meta.huts_abroad` names the version in use.
 */
export const hutsAbroad = pgTable("huts_abroad", {
  version: integer("version").primaryKey(),
  data: jsonb("data").$type<HutAbroad[]>().notNull(),
  createdAt,
});

/**
 * Recent reports per run, under a version like `snow_measurements`: the Camptocamp outings of the
 * last days, and each tour's last three (`RecentReports` in src/lib/reports/recent.ts). Only stated values,
 * never the author, the text or the pictures. `meta.reports` names the version in use.
 */
export const recentReports = pgTable("recent_reports", {
  version: integer("version").primaryKey(),
  data: jsonb("data").$type<RecentReports>().notNull(),
  createdAt,
});

/**
 * Every report of a Camptocamp route for one tour type, newest first, for a tour's page when someone asks for all of
 * them. The reports run adds the new ones; only stated values, as in `recent_reports`.
 */
export const routeReports = pgTable(
  "route_reports",
  {
    /** The route's ID on Camptocamp, as in `leg_links`. */
    externalId: text("external_id").notNull(),
    activity: text("activity", { enum: TOUR_ACTIVITIES }).notNull(),
    reports: jsonb("reports").$type<RouteReport[]>().notNull(),
    updatedAt,
  },
  (t) => [primaryKey({ columns: [t.externalId, t.activity] })],
);

/** Small facts about the data, e.g. when the tours were last imported. */
export const meta = pgTable("meta", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt,
});

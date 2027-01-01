import { ASPECTS } from "../avalanche/bulletin";
import { SKI_STYLES } from "../ski-styles";
import { TOUR_SOURCES, type TourSource } from "./sources";
import type { SameTourLink, Tour, TourSourceLink } from "./loaded";
import type { Titles } from "./titles";
import type { TourActivity } from "./tour";
import { POINT_KINDS, type PointKind } from "./waypoint-kinds";

/**
 * The cached form of one activity's tours. Next's data cache bills reads per 8 KB and keeps
 * at most 2 MB per entry, so the cached form drops what repeats or can be derived: stop and
 * place names sit in one table each, a link keeps only its end after the source's prefix,
 * and timestamps are whole seconds. About 200 bytes per tour as JSON, beside the tables.
 */
export interface PackedTours {
  activity: TourActivity;
  /** Stop id → name. */
  stops: Record<string, string>;
  /**
   * Node id (access point, summit, pass, hut) → name, elevation, MeteoSwiss forecast place and the
   * locality it is for (null: the waypoint's own page), and its position.
   */
  nodes: Record<
    string,
    [
      name: string,
      elevationM: number | null,
      forecastPlace: string | null,
      forecastLocality: string | null,
      lon: number,
      lat: number,
    ]
  >;
  /** The access points whose stop is near but not right there (`stopIsThere`). */
  farStops: number[];
  tours: PackedTour[];
}

/**
 * One tour: id, title [with its language and those in others], its sources [index in `SOURCES`, the link's end after `LINKS` (for
 * Camptocamp `<route id>/<language>`), when the record was read (Unix seconds)], route type (0 round
 * trip, 1 traverse, 2 traverse one way only), grade [label, original, rank, and only if OpenStreetMap grades it the link's end and when it was read], ascent, descent, length, highest point, its aspects as a bit mask (N = 1, NE = 2, … NW = 128), per access point its node and the ids of
 * its stops, what is there (its index in `POINT_KINDS`, -1 when not known), and without a stop how far the nearest is, and the one there without a timetable if there is one, per summit, pass, hut, crag or waterfall its node and kind (its index too), and the nodes in the order one does the tour (null when not known). Then where else the same tour is: its source as above, its title, its grade and its ID. Then 1 with a line, 0 without. Then the IDs of its variants, null without any. Last, the end of the link to its approach on Camptocamp, null without one. After that where the ascent is counted from: elevation, name, 1 with a lift; left out by the nine in ten tours without. And the styles of a cross-country trail as a bit mask (classic = 1, skating = 2), left out by every other tour.
 */
type PackedTour = [
  id: number,
  title: PackedTitle,
  sources: PackedLink[],
  routeType: 0 | 1 | 2,
  grade: [label: string, original: string, rank: number, link?: string, fetchedAt?: number] | null,
  ascentM: number | null,
  descentM: number | null,
  distanceKm: number | null,
  highestPointM: number | null,
  aspects: number,
  accessPoints: [nodeId: number, stopIds: string[], kind: number, untimedId?: string | null][],
  points: [nodeId: number, kind: number][],
  waypointOrder: number[] | null,
  alsoAt: [...link: PackedLink, title: PackedTitle, id: number][],
  hasLine: 0 | 1,
  variants: number[] | null,
  approach: string | null,
  climbFrom?: [elevationM: number | null, name: string | null, withLift: 0 | 1] | null,
  skiStyles?: number,
];

/** Its language, and the titles in others. */
type PackedTitle = [title: string, lang: string, titles?: Titles];

type PackedLink = [source: number, link: string, fetchedAt: number];

/**
 * The version of this form. Next's data cache keeps entries across deployments, so it is
 * part of the cache key: raise it whenever PackedTour changes, or a new deployment reads
 * entries an older one wrote.
 */
export const PACK_FORMAT = 43;

/** The sources by their packed index: append only, or raise PACK_FORMAT. */
const SOURCES = Object.keys(TOUR_SOURCES) as TourSource[];
/** What every link of a source starts with (they are built by its mapping, e.g. mapRoute in src/lib/sources/camptocamp/route.ts mapStage in src/lib/sources/astra-routes/stage.ts and mapTour in src/lib/sources/swisstopo-routes/tour.ts). */
const LINKS: Record<TourSource, string> = {
  camptocamp: "https://www.camptocamp.org/routes/",
  mountainbikeland: "https://schweizmobil.ch/de/mountainbikeland/route-",
  wanderland: "https://schweizmobil.ch/de/wanderland/route-",
  // SchweizMobil's or the federal map's.
  snowshoe_trails: "https://",
  winter_trails: "https://",
  swisstopo: "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/",
  via_ferratas: "https://map.geo.admin.ch/",
  cross_country_trails: "https://schweizmobil.ch/de/langlaufen/route-",
  veloland: "https://schweizmobil.ch/de/veloland/route-",
};
/** What the link to a grade on OpenStreetMap starts with. */
const GRADES = "https://www.openstreetmap.org/";

/** What the link to an approach starts with: a route's page on Camptocamp, or a crag's. */
const APPROACHES = "https://www.camptocamp.org/";

/** Some of `all` as a bit mask, the first as 1; what isn't among them is left out. */
const packSet = (all: readonly string[], some: readonly string[]) =>
  some.reduce((mask, value) => mask | (all.includes(value) ? 1 << all.indexOf(value) : 0), 0);
const unpackSet = <T extends string>(all: readonly T[], mask: number): T[] => all.filter((_, bit) => mask & (1 << bit));

const seconds = (iso: string) => Math.round(Date.parse(iso) / 1000);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

const packLink = (link: TourSourceLink): PackedLink => [
  SOURCES.indexOf(link.source),
  link.url.slice(LINKS[link.source].length),
  seconds(link.fetchedAt),
];

const packTitle = ({ title, lang, titles }: Pick<Tour, "title" | "lang" | "titles">): PackedTitle =>
  titles ? [title, lang, titles] : [title, lang];
const unpackTitle = ([title, lang, titles]: PackedTitle) => ({ title, lang, titles: titles ?? null });

/** A round trip's direction isn't kept: it doesn't change how one gets there. */
function routeTypeCode({ routeType, oneWay }: Tour): PackedTour[3] {
  if (routeType === "round-trip") {
    return 0;
  }
  return oneWay ? 2 : 1;
}

const packClimbFrom = (from: Tour["climbFrom"]): PackedTour[17] =>
  from && [from.elevationM, from.name, from.withLift ? 1 : 0];

/** The last values, without those at the end that a tour doesn't have. */
function packRare({ climbFrom, skiStyles }: Tour): [] | [PackedTour[17]] | [PackedTour[17], number] {
  if (skiStyles.length > 0) {
    return [packClimbFrom(climbFrom), packSet(SKI_STYLES, skiStyles)];
  }
  return climbFrom ? [packClimbFrom(climbFrom)] : [];
}

const packGrade = ({ label, original, rank, from }: NonNullable<Tour["grade"]>): PackedTour[4] =>
  from ? [label, original, rank, from.url.slice(GRADES.length), seconds(from.fetchedAt)] : [label, original, rank];

function unpackGrade([label, original, rank, link, fetchedAt]: NonNullable<PackedTour[4]>): Tour["grade"] {
  const grade = { label, original, rank };
  return link === undefined || fetchedAt === undefined
    ? grade
    : { ...grade, from: { url: GRADES + link, fetchedAt: iso(fetchedAt) } };
}

export function packTours(activity: TourActivity, tours: readonly Tour[]): PackedTours {
  const stops: PackedTours["stops"] = {};
  const nodes: PackedTours["nodes"] = {};
  const farStops = new Set<number>();
  const packed = tours.map((tour): PackedTour => {
    const accessPoints = tour.accessPoints.map((point): PackedTour[10][number] => {
      nodes[point.id] = [
        point.name,
        point.elevationM,
        point.forecastPage?.place ?? null,
        point.forecastPage?.locality ?? null,
        point.position.lon,
        point.position.lat,
      ];
      const stopIds = point.stops.map((stop) => {
        stops[stop.id] = stop.name;
        return stop.id;
      });
      const kind = point.kind === null ? -1 : POINT_KINDS.indexOf(point.kind);
      if (!point.remote) {
        if (!point.stopIsThere) {
          farStops.add(point.id);
        }
        return [point.id, stopIds, kind];
      }
      const { untimed } = point.remote;
      if (!untimed) {
        return [point.id, stopIds, kind, null];
      }
      stops[untimed.id] = untimed.name;
      return [point.id, stopIds, kind, untimed.id];
    });
    const points = tour.points.map((point): PackedTour[11][number] => {
      // A node that is also an access point keeps its forecast page.
      if (!(point.id in nodes)) {
        nodes[point.id] = [
          point.name,
          point.elevationM,
          point.forecastPage?.place ?? null,
          null,
          point.position.lon,
          point.position.lat,
        ];
      }
      return [point.id, POINT_KINDS.indexOf(point.kind)];
    });
    return [
      tour.id,
      packTitle(tour),
      tour.sources.map(packLink),
      routeTypeCode(tour),
      tour.grade && packGrade(tour.grade),
      tour.ascentM,
      tour.descentM,
      tour.distanceKm,
      tour.highestPointM,
      packSet(ASPECTS, tour.aspects),
      accessPoints,
      points,
      tour.waypointOrder,
      tour.alsoAt.map((link) => [...packLink(link), packTitle(link), link.id]),
      tour.hasLine ? 1 : 0,
      tour.variants.length > 0 ? tour.variants : null,
      tour.approachUrl?.slice(APPROACHES.length) ?? null,
      ...packRare(tour),
    ];
  });
  return { activity, stops, nodes, farStops: [...farStops], tours: packed };
}

function unpackLink([index, link, fetchedAt]: PackedLink): TourSourceLink {
  // Written by packTours from SOURCES, with the same PACK_FORMAT.
  const source = SOURCES[index] as TourSource;
  return { source, url: LINKS[source] + link, fetchedAt: iso(fetchedAt) };
}

const unpackSameTour = ([source, link, fetchedAt, title, id]: PackedTour[13][number]): SameTourLink => ({
  id,
  ...unpackLink([source, link, fetchedAt]),
  ...unpackTitle(title),
});

export function unpackTours(packed: PackedTours): Tour[] {
  const node = (id: number) => packed.nodes[id] ?? ["", null, null, null, 0, 0];
  const farStops = new Set(packed.farStops);
  return packed.tours.map(
    ([
      id,
      title,
      sources,
      routeType,
      grade,
      ascentM,
      descentM,
      distanceKm,
      highestPointM,
      aspects,
      accessPoints,
      points,
      waypointOrder,
      alsoAt,
      hasLine,
      variants,
      approach,
      climbFrom,
      skiStyles = 0,
    ]) => ({
      id,
      activity: packed.activity,
      ...unpackTitle(title),
      sources: sources.map(unpackLink) as Tour["sources"],
      alsoAt: alsoAt.map(unpackSameTour),
      routeType: routeType === 0 ? "round-trip" : "traverse",
      oneWay: routeType === 2,
      hasLine: hasLine === 1,
      variants: variants ?? [],
      approachUrl: approach === null ? null : APPROACHES + approach,
      grade: grade && unpackGrade(grade),
      ascentM,
      descentM,
      distanceKm,
      highestPointM,
      climbFrom: climbFrom ? { elevationM: climbFrom[0], name: climbFrom[1], withLift: climbFrom[2] === 1 } : null,
      aspects: unpackSet(ASPECTS, aspects),
      skiStyles: unpackSet(SKI_STYLES, skiStyles),
      waypointOrder,
      accessPoints: accessPoints.map(([nodeId, stops, kind, untimedId]) => {
        const [name, elevationM, place, locality, lon, lat] = node(nodeId);
        const stop = (id: string) => ({ id, name: packed.stops[id] ?? id });
        return {
          id: nodeId,
          name,
          elevationM,
          position: { lon, lat },
          forecastPage: place === null ? null : { place, locality },
          stops: stops.map(stop),
          kind: POINT_KINDS[kind] ?? null,
          stopIsThere: untimedId === undefined && !farStops.has(nodeId),
          remote: untimedId === undefined ? null : { untimed: untimedId === null ? null : stop(untimedId) },
        };
      }),
      points: points.map(([nodeId, kind]) => {
        const [name, elevationM, place, locality, lon, lat] = node(nodeId);
        return {
          id: nodeId,
          kind: POINT_KINDS[kind] as PointKind,
          name,
          elevationM,
          position: { lon, lat },
          // A summit, pass or hut links only its own page, never a village's.
          forecastPage: place === null || locality !== null ? null : { place, locality: null },
        };
      }),
    }),
  );
}

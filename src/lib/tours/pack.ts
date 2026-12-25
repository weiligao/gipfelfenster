import { ASPECTS } from "../avalanche/bulletin";
import { TOUR_SOURCES, type TourSource } from "./sources";
import type { SameTourLink, Tour, TourSourceLink } from "./loaded";
import type { TourActivity } from "./tour";
import { POINT_KINDS, type PointKind } from "./waypoint-kinds";

/**
 * The cached form of one activity's tours. Next's data cache bills reads per 8 KB and keeps
 * at most 2 MB per entry, so the cached form drops what repeats or can be derived: stop and
 * place names sit in one table each, a link keeps only its end after the source's prefix,
 * and timestamps are whole seconds. Under 200 bytes per tour as JSON, beside the tables.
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
  tours: PackedTour[];
}

/**
 * One tour: id, title, its sources [index in `SOURCES`, the link's end after `LINKS` (for
 * Camptocamp `<route id>/<language>`), when the record was read (Unix seconds)], route type (0 round
 * trip, 1 traverse, 2 traverse one way only), grade [label, original, rank], ascent, descent, highest point, its aspects as a bit mask (N = 1, NE = 2, … NW = 128), per access point its node and the ids of
 * its stops, and without one what is there (a kind as below, -1 for none) and how far the nearest is, per summit, pass, hut, crag or waterfall its node and kind (0 summit, 1 pass, 2 hut, 3 crag,
 * 4 waterfall), the nodes in the order one does the tour (null when not known), and the places along its
 * line with a forecast of their own, each with its distance from the start in kilometers and its elevation. Then where else the same tour is: its source as above, its title, its grade and its ID. Then its days, null for one. Last, 1 with a line, 0 without.
 */
type PackedTour = [
  id: number,
  title: string,
  sources: PackedLink[],
  routeType: 0 | 1 | 2,
  grade: [label: string, original: string, rank: number] | null,
  ascentM: number | null,
  descentM: number | null,
  highestPointM: number | null,
  aspects: number,
  accessPoints: [nodeId: number, stopIds: string[], kind?: number, stopM?: number | null][],
  points: [nodeId: number, kind: number][],
  waypointOrder: number[] | null,
  routePoints: [nodeId: number, km: number, elevationM: number | null][],
  alsoAt: [...link: PackedLink, title: string, gradeLabel: string | null, id: number][],
  days: number[] | null,
  hasLine: 0 | 1,
];

type PackedLink = [source: number, link: string, fetchedAt: number];

/**
 * The version of this form. Next's data cache keeps entries across deployments, so it is
 * part of the cache key: raise it whenever PackedTour changes, or a new deployment reads
 * entries an older one wrote.
 */
export const PACK_FORMAT = 20;

/** What can be at an end without a stop, by its packed index. */
const REMOTE_KINDS = ["hut", "summit", "pass"] as const;

/** The sources by their packed index: append only, or raise PACK_FORMAT. */
const SOURCES = Object.keys(TOUR_SOURCES) as TourSource[];
/** What every link of a source starts with (they are built by its mapping, e.g. mapRoute in src/lib/sources/camptocamp/route.ts mapStage in src/lib/sources/astra-routes/stage.ts and mapTour in src/lib/sources/swisstopo-routes/tour.ts). */
const LINKS: Record<TourSource, string> = {
  camptocamp: "https://www.camptocamp.org/routes/",
  mountainbikeland: "https://schweizmobil.ch/de/mountainbikeland/route-",
  wanderland: "https://schweizmobil.ch/de/wanderland/route-",
  swisstopo: "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/",
};

const ASPECT_BITS: readonly string[] = ASPECTS;
const packAspects = (aspects: readonly string[]) =>
  aspects.reduce((mask, aspect) => mask | (ASPECT_BITS.includes(aspect) ? 1 << ASPECT_BITS.indexOf(aspect) : 0), 0);
const unpackAspects = (mask: number) => ASPECT_BITS.filter((_, bit) => mask & (1 << bit));

const seconds = (iso: string) => Math.round(Date.parse(iso) / 1000);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

const packLink = (link: TourSourceLink): PackedLink => [
  SOURCES.indexOf(link.source),
  link.url.slice(LINKS[link.source].length),
  seconds(link.fetchedAt),
];

/** A round trip's direction isn't kept: it doesn't change how one gets there. */
function routeTypeCode({ routeType, oneWay }: Tour): PackedTour[3] {
  if (routeType === "round-trip") {
    return 0;
  }
  return oneWay ? 2 : 1;
}

export function packTours(activity: TourActivity, tours: readonly Tour[]): PackedTours {
  const stops: PackedTours["stops"] = {};
  const nodes: PackedTours["nodes"] = {};
  const packed = tours.map((tour): PackedTour => {
    const accessPoints = tour.accessPoints.map((point): PackedTour[9][number] => {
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
      const { remote } = point;
      return remote
        ? [point.id, stopIds, remote.kind === null ? -1 : REMOTE_KINDS.indexOf(remote.kind), remote.stopM]
        : [point.id, stopIds];
    });
    const points = tour.points.map((point): PackedTour[10][number] => {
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
      tour.title,
      tour.sources.map(packLink),
      routeTypeCode(tour),
      tour.grade && [tour.grade.label, tour.grade.original, tour.grade.rank],
      tour.ascentM,
      tour.descentM,
      tour.highestPointM,
      packAspects(tour.aspects),
      accessPoints,
      points,
      tour.waypointOrder,
      tour.routePoints.map(({ id, km, elevationM }) => [id, km, elevationM]),
      tour.alsoAt.map((link) => [...packLink(link), link.title, link.gradeLabel, link.id]),
      tour.days.length === 1 && tour.days[0] === 1 ? null : tour.days,
      tour.hasLine ? 1 : 0,
    ];
  });
  return { activity, stops, nodes, tours: packed };
}

function unpackLink([index, link, fetchedAt]: PackedLink): TourSourceLink {
  // Written by packTours from SOURCES, with the same PACK_FORMAT.
  const source = SOURCES[index] as TourSource;
  return { source, url: LINKS[source] + link, fetchedAt: iso(fetchedAt) };
}

const unpackSameTour = ([source, link, fetchedAt, title, gradeLabel, id]: PackedTour[13][number]): SameTourLink => ({
  id,
  ...unpackLink([source, link, fetchedAt]),
  title,
  gradeLabel,
});

export function unpackTours(packed: PackedTours): Tour[] {
  const node = (id: number) => packed.nodes[id] ?? ["", null, null, null, 0, 0];
  return packed.tours.map(
    ([
      id,
      title,
      sources,
      routeType,
      grade,
      ascentM,
      descentM,
      highestPointM,
      aspects,
      accessPoints,
      points,
      waypointOrder,
      routePoints,
      alsoAt,
      days,
      hasLine,
    ]) => ({
      id,
      activity: packed.activity,
      title,
      sources: sources.map(unpackLink) as Tour["sources"],
      alsoAt: alsoAt.map(unpackSameTour),
      routeType: routeType === 0 ? "round-trip" : "traverse",
      oneWay: routeType === 2,
      days: days ?? [1],
      hasLine: hasLine === 1,
      grade: grade && { label: grade[0], original: grade[1], rank: grade[2] },
      ascentM,
      descentM,
      highestPointM,
      aspects: unpackAspects(aspects),
      waypointOrder,
      routePoints: routePoints.map(([nodeId, km, elevationM]) => ({ id: nodeId, km, elevationM })),
      accessPoints: accessPoints.map(([nodeId, stops, kind, stopM]) => {
        const [name, elevationM, place, locality, lon, lat] = node(nodeId);
        return {
          id: nodeId,
          name,
          elevationM,
          position: { lon, lat },
          forecastPage: place === null ? null : { place, locality },
          stops: stops.map((stopId) => ({ id: stopId, name: packed.stops[stopId] ?? stopId })),
          remote: kind === undefined ? null : { kind: REMOTE_KINDS[kind] ?? null, stopM: stopM ?? null },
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

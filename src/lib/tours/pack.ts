import { ASPECTS } from "../avalanche/bulletin";
import type { TourActivity } from "./tour";
import type { Tour } from "./filter";

/**
 * The cached form of one activity's tours. Next's data cache bills reads per 8 KB and keeps
 * at most 2 MB per entry, so the cached form drops what repeats or can be derived: stop and
 * place names sit in one table each, the Camptocamp link keeps only its route and language,
 * and timestamps are whole seconds. About 150 bytes per tour as JSON.
 */
export interface PackedTours {
  activity: TourActivity;
  /** Stop id → name. */
  stops: Record<string, string>;
  /**
   * Node id (access point, summit, pass, hut) → name, elevation, MeteoSwiss forecast place and the
   * locality it is for (null: the waypoint's own page).
   */
  nodes: Record<
    string,
    [name: string, elevationM: number | null, forecastPlace: string | null, forecastLocality: string | null]
  >;
  tours: PackedTour[];
}

/**
 * One tour: id, title, the Camptocamp link's end (`<route id>/<language>`), route type (0 round
 * trip, 1 traverse), grade [label, original, rank], ascent, descent, highest point, when it
 * was read from Camptocamp (Unix seconds), its aspects as a bit mask (N = 1, NE = 2, … NW = 128), per access point its node, position and the ids of
 * its stops, and per summit, pass, hut, crag or waterfall its node and kind (0 summit, 1 pass, 2 hut, 3 crag,
 * 4 waterfall).
 */
type PackedTour = [
  id: number,
  title: string,
  link: string,
  routeType: 0 | 1,
  grade: [label: string, original: string, rank: number] | null,
  ascentM: number | null,
  descentM: number | null,
  highestPointM: number | null,
  fetchedAt: number,
  aspects: number,
  accessPoints: [nodeId: number, lon: number, lat: number, stopIds: string[]][],
  points: [nodeId: number, kind: 0 | 1 | 2 | 3 | 4][],
];

/**
 * The version of this form. Next's data cache keeps entries across deployments, so it is
 * part of the cache key: raise it whenever PackedTour changes, or a new deployment reads
 * entries an older one wrote.
 */
export const PACK_FORMAT = 7;

const KINDS = ["summit", "pass", "hut", "crag", "waterfall"] as const;
const KIND_CODES = { summit: 0, pass: 1, hut: 2, crag: 3, waterfall: 4 } as const;

const LINK = "https://www.camptocamp.org/routes/";

const ASPECT_BITS: readonly string[] = ASPECTS;
const packAspects = (aspects: readonly string[]) =>
  aspects.reduce((mask, aspect) => mask | (ASPECT_BITS.includes(aspect) ? 1 << ASPECT_BITS.indexOf(aspect) : 0), 0);
const unpackAspects = (mask: number) => ASPECT_BITS.filter((_, bit) => mask & (1 << bit));

const seconds = (iso: string) => Math.round(Date.parse(iso) / 1000);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

export function packTours(activity: TourActivity, tours: readonly Tour[]): PackedTours {
  const stops: PackedTours["stops"] = {};
  const nodes: PackedTours["nodes"] = {};
  const packed = tours.map((tour): PackedTour => {
    const accessPoints = tour.accessPoints.map((point): PackedTour[10][number] => {
      nodes[point.id] = [
        point.name,
        point.elevationM,
        point.forecastPage?.place ?? null,
        point.forecastPage?.locality ?? null,
      ];
      return [
        point.id,
        point.position.lon,
        point.position.lat,
        point.stops.map((stop) => {
          stops[stop.id] = stop.name;
          return stop.id;
        }),
      ];
    });
    const points = tour.points.map((point): PackedTour[11][number] => {
      // A node that is also an access point keeps its forecast page.
      if (!(point.id in nodes)) {
        nodes[point.id] = [point.name, point.elevationM, point.forecastPage?.place ?? null, null];
      }
      return [point.id, KIND_CODES[point.kind]];
    });
    return [
      tour.id,
      tour.title,
      // Every link is built by mapRoute (src/lib/sources/camptocamp/route.ts) and starts with LINK.
      tour.url.slice(LINK.length),
      tour.routeType === "traverse" ? 1 : 0,
      tour.grade && [tour.grade.label, tour.grade.original, tour.grade.rank],
      tour.ascentM,
      tour.descentM,
      tour.highestPointM,
      seconds(tour.fetchedAt),
      packAspects(tour.aspects),
      accessPoints,
      points,
    ];
  });
  return { activity, stops, nodes, tours: packed };
}

export function unpackTours(packed: PackedTours): Tour[] {
  const node = (id: number) => packed.nodes[id] ?? ["", null, null, null];
  return packed.tours.map(
    ([
      id,
      title,
      link,
      routeType,
      grade,
      ascentM,
      descentM,
      highestPointM,
      fetchedAt,
      aspects,
      accessPoints,
      points,
    ]) => ({
      id,
      activity: packed.activity,
      title,
      url: LINK + link,
      routeType: routeType === 1 ? "traverse" : "round-trip",
      grade: grade && { label: grade[0], original: grade[1], rank: grade[2] },
      ascentM,
      descentM,
      highestPointM,
      fetchedAt: iso(fetchedAt),
      aspects: unpackAspects(aspects),
      accessPoints: accessPoints.map(([nodeId, lon, lat, stops]) => {
        const [name, elevationM, place, locality] = node(nodeId);
        return {
          id: nodeId,
          name,
          elevationM,
          position: { lon, lat },
          forecastPage: place === null ? null : { place, locality },
          stops: stops.map((stopId) => ({ id: stopId, name: packed.stops[stopId] ?? stopId })),
        };
      }),
      points: points.map(([nodeId, kind]) => {
        const [name, elevationM, place, locality] = node(nodeId);
        return {
          id: nodeId,
          kind: KINDS[kind],
          name,
          elevationM,
          // A summit, pass or hut links only its own page, never a village's.
          forecastPage: place === null || locality !== null ? null : { place, locality: null },
        };
      }),
    }),
  );
}

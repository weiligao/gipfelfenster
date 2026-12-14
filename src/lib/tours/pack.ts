import type { TourActivity } from "./tour";
import type { Tour } from "./filter";

/**
 * The cached form of one activity's tours. Next's data cache bills reads per 8 KB and keeps
 * at most 2 MB per entry, so the cached form drops what repeats or can be derived: stop
 * names sit in one table, the Camptocamp link keeps only its route and language, and
 * timestamps are whole seconds. About 120 bytes per tour as JSON.
 */
export interface PackedTours {
  activity: TourActivity;
  /** Stop id → name. */
  stops: Record<string, string>;
  tours: PackedTour[];
}

/**
 * One tour: id, title, the Camptocamp link's end (`<route id>/<language>`), route type (0 round
 * trip, 1 traverse), grade [label, original, rank], ascent, descent, highest point, when it
 * was read from Camptocamp (Unix seconds), and per access point its position and the ids of its
 * stops.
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
  accessPoints: [lon: number, lat: number, stopIds: string[]][],
];

/**
 * The version of this form. Next's data cache keeps entries across deployments, so it is
 * part of the cache key: raise it whenever PackedTour changes, or a new deployment reads
 * entries an older one wrote.
 */
export const PACK_FORMAT = 3;

const LINK = "https://www.camptocamp.org/routes/";

const seconds = (iso: string) => Math.round(Date.parse(iso) / 1000);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

export function packTours(activity: TourActivity, tours: readonly Tour[]): PackedTours {
  const stops: Record<string, string> = {};
  const packed = tours.map((tour): PackedTour => {
    const accessPoints = tour.accessPoints.map((point): PackedTour[9][number] => [
      point.position.lon,
      point.position.lat,
      point.stops.map((stop) => {
        stops[stop.id] = stop.name;
        return stop.id;
      }),
    ]);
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
      accessPoints,
    ];
  });
  return { activity, stops, tours: packed };
}

export function unpackTours(packed: PackedTours): Tour[] {
  return packed.tours.map(
    ([id, title, link, routeType, grade, ascentM, descentM, highestPointM, fetchedAt, points]) => ({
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
      accessPoints: points.map(([lon, lat, stops]) => ({
        position: { lon, lat },
        stops: stops.map((stopId) => ({ id: stopId, name: packed.stops[stopId] ?? stopId })),
      })),
    }),
  );
}

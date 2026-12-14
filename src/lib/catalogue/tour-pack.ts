import type { TourActivity } from "./camptocamp";
import type { CatalogueTour } from "./tour-filter";

/**
 * The cached form of one activity's tours. Next's data cache bills reads per 8 KB and keeps
 * at most 2 MB per entry, so the cached form drops what repeats or can be derived: stop
 * names sit in one table, the Camptocamp link keeps only its route and language, and
 * timestamps are whole seconds. About 150 bytes per tour as JSON.
 */
export interface PackedTours {
  activity: TourActivity;
  /** Stop id → name. */
  stops: Record<string, string>;
  tours: PackedTour[];
}

/**
 * One tour: id, title, the Camptocamp link's end (`<route id>/<language>`), route type (0 round
 * trip, 1 traverse), grade [label, original, rank], ascent, descent, highest point, moving
 * time in minutes, ascent share in thousandths, when it was read from Camptocamp and when
 * its stops were (Unix seconds), and per access point its stops as [id, metres].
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
  durationMin: number | null,
  ascentShare: number,
  fetchedAt: number,
  stopsAsOf: number,
  accessPoints: [stopId: string, distanceM: number][][],
];

const LINK = "https://www.camptocamp.org/routes/";

const seconds = (iso: string) => Math.round(Date.parse(iso) / 1000);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

export function packTours(activity: TourActivity, tours: readonly CatalogueTour[]): PackedTours {
  const stops: Record<string, string> = {};
  const packed = tours.map((tour): PackedTour => {
    const accessPoints = tour.accessPoints.map((point) =>
      point.stops.map((stop): [string, number] => {
        stops[stop.id] = stop.name;
        return [stop.id, stop.distanceM];
      }),
    );
    return [
      tour.id,
      tour.title,
      // Every link is built by mapRoute (src/lib/catalogue/camptocamp.ts) and starts with LINK.
      tour.url.slice(LINK.length),
      tour.routeType === "traverse" ? 1 : 0,
      tour.grade && [tour.grade.label, tour.grade.original, tour.grade.rank],
      tour.ascentM,
      tour.descentM,
      tour.highestPointM,
      tour.durationMin,
      Math.round(tour.ascentShare * 1000),
      seconds(tour.fetchedAt),
      seconds(tour.stopsAsOf),
      accessPoints,
    ];
  });
  return { activity, stops, tours: packed };
}

export function unpackTours(packed: PackedTours): CatalogueTour[] {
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
      durationMin,
      share,
      fetchedAt,
      stopsAsOf,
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
      durationMin,
      ascentShare: share / 1000,
      fetchedAt: iso(fetchedAt),
      accessPoints: points.map((stops) => ({
        stops: stops.map(([stopId, distanceM]) => ({ id: stopId, name: packed.stops[stopId] ?? stopId, distanceM })),
      })),
      stopsAsOf: iso(stopsAsOf),
    }),
  );
}

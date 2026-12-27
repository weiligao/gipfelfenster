import { distanceKm, type LonLat } from "../geo";
import type { Tour } from "./loaded";
import { sameName } from "./named-places";
import type { TourActivity } from "./tour";
import type { PointKind } from "./waypoint-kinds";

/** Climbs at one crag or up one face are climbs of their own, not variants: up to 40 share a target. */
const WITHOUT_TARGET: ReadonlySet<TourActivity> = new Set(["rock_climbing", "ice_climbing"]);
const TARGET_KINDS: ReadonlySet<PointKind> = new Set(["summit", "pass", "hut"]);

/** The most variants listed with a tour; the map has a color for each (`ROUTE_COLORS`). */
export const MAX_OTHER_ROUTES = 6;

/** The sources place the same summit up to this far apart. */
const MAX_TARGET_KM = 0.15;
const MAX_TARGET_M = 15;

interface Target {
  position: LonLat;
  elevationM: number | null;
}

/**
 * Where a tour leads: the highest waypoint its title names before the colon ("Gipfel: Von Süden"), otherwise
 * its highest summit, pass or hut. In December 2026 that was the target its source states for all but 5 of 4,790
 * tours. Signposted routes go from place to place and have none.
 */
function targetOf(tour: Tour): Target | null {
  const { source } = tour.sources[0];
  if (WITHOUT_TARGET.has(tour.activity) || (source !== "camptocamp" && source !== "swisstopo")) {
    return null;
  }
  // They come highest first (`loadTours`).
  const heading = { name: tour.title.split(": ")[0] ?? "" };
  return (
    tour.points.find((point) => sameName(point, heading)) ??
    tour.points.find(({ kind }) => TARGET_KINDS.has(kind)) ??
    null
  );
}

/** Each tour's target, worked out once: a search compares a tour with every other of its activity. */
const targets = new WeakMap<Tour, Target | null>();

function knownTarget(tour: Tour): Target | null {
  let target = targets.get(tour);
  if (target === undefined) {
    target = targetOf(tour);
    targets.set(tour, target);
  }
  return target;
}

function sameTarget(a: Tour, b: Tour): boolean {
  const [target, other] = [knownTarget(a), knownTarget(b)];
  return (
    target !== null &&
    other !== null &&
    (target.elevationM === null ||
      other.elevationM === null ||
      Math.abs(target.elevationM - other.elevationM) <= MAX_TARGET_M) &&
    distanceKm(target.position, other.position) <= MAX_TARGET_KM
  );
}

/** Whether two tours are variants: both lead to the same target, or they share most of the way (`relatedTours`). */
export function areVariants(tour: Tour, other: Tour): boolean {
  return (
    other.id !== tour.id &&
    other.activity === tour.activity &&
    (tour.variants.includes(other.id) || sameTarget(tour, other))
  );
}

/** The IDs of the tours of `activity` that have variants: sorted by latitude, each only meets those as far north. */
export function toursWithVariants(tours: readonly Tour[], activity: TourActivity): ReadonlySet<number> {
  const own = tours.filter((tour) => tour.activity === activity);
  const found = new Set(own.filter(({ variants }) => variants.length > 0).map(({ id }) => id));
  const led = own
    .flatMap((tour) => {
      const target = knownTarget(tour);
      return target ? [{ tour, lat: target.position.lat }] : [];
    })
    .sort((a, b) => a.lat - b.lat);
  led.forEach(({ tour, lat }, index) => {
    for (let next = index + 1; next < led.length; next++) {
      const other = led[next];
      // A degree of latitude is a little over 111 km.
      if (!other || other.lat - lat > MAX_TARGET_KM / 111) {
        break;
      }
      if (sameTarget(tour, other.tour)) {
        found.add(tour.id).add(other.tour.id);
      }
    }
  });
  return found;
}

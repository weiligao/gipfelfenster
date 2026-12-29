import { distanceKm, type LonLat } from "../geo";
import { traverseEnds } from "./journey-ends";
import type { Tour } from "./loaded";
import { partsOf, sameName } from "./named-places";
import { isClimb, type TourActivity } from "./tour";
import type { PointKind } from "./waypoint-kinds";

const TARGET_KINDS: ReadonlySet<PointKind> = new Set(["summit", "pass", "hut"]);
/** Climbs also lead to a crag or an icefall. */
const CLIMB_KINDS: ReadonlySet<PointKind> = new Set([...TARGET_KINDS, "crag", "waterfall"]);

/** The sources place the same summit up to this far apart. */
const MAX_TARGET_KM = 0.15;
const MAX_TARGET_M = 15;

export interface Target {
  name: string;
  kind: PointKind;
  position: LonLat;
  elevationM: number | null;
}

/** Whether a title has one of the names of a place in it, as whole words. */
function names(title: string, place: { name: string }): boolean {
  const words = (text: string) =>
    ` ${text
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .join(" ")} `;
  return partsOf(place.name).some((part) => words(title).includes(words(part)));
}

/**
 * Where a tour leads: the highest waypoint its title names before the colon ("Gipfel: Von Süden"), otherwise
 * its highest summit, pass or hut, with climbs also crag or icefall. In December 2026 that was the target its source states for all but 5 of 4,790
 * tours. Signposted routes go from place to place: only one that isn't a stage has a target, the highest summit,
 * pass or hut its title names ("Sentiero del Monte Generoso"). Stages name where they end, such as a pass.
 */
function targetOf(tour: Tour): Target | null {
  const { source } = tour.sources[0];
  if (source !== "camptocamp" && source !== "swisstopo") {
    const isStage = tour.title.includes(": ");
    const named = tour.points.find((point) => TARGET_KINDS.has(point.kind) && names(tour.title, point));
    return isStage || !named ? null : named;
  }
  // They come highest first (`loadTours`).
  const kinds = isClimb(tour.activity) ? CLIMB_KINDS : TARGET_KINDS;
  const heading = { name: tour.title.split(": ")[0] ?? "" };
  return (
    tour.points.find((point) => sameName(point, heading)) ?? tour.points.find(({ kind }) => kinds.has(kind)) ?? null
  );
}

/** Each tour's target, worked out once: a search compares a tour with every other of its activity. */
const targets = new WeakMap<Tour, Target | null>();

export function knownTarget(tour: Tour): Target | null {
  let target = targets.get(tour);
  if (target === undefined) {
    target = targetOf(tour);
    targets.set(tour, target);
  }
  return target;
}

/** What the list shows as a tour's target: without a known one, a route from place to place leads to its end. */
export function shownTarget(tour: Tour): Pick<Target, "name" | "elevationM"> | null {
  return knownTarget(tour) ?? (tour.routeType === "traverse" ? traverseEnds(tour.accessPoints)[1] : null);
}

/** Whether a tour starts where it leads: a descent, which isn't a variant of the ways up. */
function startsAtTarget(tour: Tour): boolean {
  const target = knownTarget(tour);
  const [start] = tour.accessPoints;
  return (
    tour.routeType === "traverse" &&
    target !== null &&
    start !== undefined &&
    distanceKm(start.position, target.position) <= MAX_TARGET_KM
  );
}

function sameTarget(a: Tour, b: Tour): boolean {
  const [target, other] = [knownTarget(a), knownTarget(b)];
  return (
    target !== null &&
    other !== null &&
    (target.elevationM === null ||
      other.elevationM === null ||
      Math.abs(target.elevationM - other.elevationM) <= MAX_TARGET_M) &&
    distanceKm(target.position, other.position) <= MAX_TARGET_KM &&
    startsAtTarget(a) === startsAtTarget(b)
  );
}

/** Whether two tours are variants, or climbs at the same place: both lead to the same target, or they share most of the way (`relatedTours`). */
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

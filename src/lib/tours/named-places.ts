import { distanceKm, type LonLat } from "../geo";
import type { HighPoint } from "./high-points";
import type { ImportedEnd, ImportedPlace, ImportedPoint } from "./imported";
import { samplesAlong, type LinePoint } from "./line";

/**
 * Finds the summits, passes, huts and stops at places on a route, for sources that name none or only
 * their target. The names come from swisstopo (`src/lib/sources/swissnames/`).
 */

export interface NamedPlace {
  id: string;
  kind: NamedKind;
  name: string;
  position: LonLat;
  elevationM: number;
}

type NamedKind = "summit" | "pass" | "hut" | "stop";

/** A summit, pass or hut this near a high point is a waypoint, if it is about as high. */
export const HIGH_POINT_KM = 0.2;
const HIGH_POINT_M = 50;
/** A route passes a pass or hut this near its line. */
export const ON_ROUTE_KM = 0.05;
/** Waypoints nearer to each other than this are one. */
const SAME_WAYPOINT_KM = 0.2;
/** So are places of one name this near: swisstopo has some passes twice, on the road and on the path. */
const SAME_NAME_KM = 1;
/** A tour's target is the pass or summit this near, if about as high; one with the target's name may be farther. */
const TARGET_KM = 0.1;
const TARGET_M = 30;
const TARGET_BY_NAME_KM = 0.5;
/** A tour starts at a hut, summit or pass this near, or else at a stop within `END_STOP_KM`. */
const END_KM = 0.1;
const END_STOP_KM = 0.2;

/** Cells of about 1.1 km by 0.8 km: whatever is within `MAX_KM` of a place lies in its cell or one next to it. */
const CELL_DEGREES = 0.01;
const MAX_KM = 0.5;

type Found<Kind extends NamedKind> = { place: NamedPlace & { kind: Kind }; km: number };

export class NamedPlaces {
  private readonly cells = new Map<string, NamedPlace[]>();

  constructor(places: readonly NamedPlace[]) {
    for (const place of places) {
      const key = this.key(place.position);
      this.cells.set(key, [...(this.cells.get(key) ?? []), place]);
    }
  }

  /** The places of these kinds within `km` (at most `MAX_KM`), the nearest first. */
  near<Kind extends NamedKind>(position: LonLat, km: number, kinds: readonly Kind[]): Found<Kind>[] {
    const wanted = (place: NamedPlace): place is Found<Kind>["place"] =>
      (kinds as readonly NamedKind[]).includes(place.kind);
    return [-1, 0, 1]
      .flatMap((dx) => [-1, 0, 1].flatMap((dy) => this.cells.get(this.key(position, dx, dy)) ?? []))
      .filter(wanted)
      .map((place) => ({ place, km: distanceKm(position, place.position) }))
      .filter((found) => found.km <= Math.min(km, MAX_KM))
      .sort((a, b) => a.km - b.km);
  }

  private key({ lon, lat }: LonLat, dx = 0, dy = 0): string {
    return `${Math.floor(lon / CELL_DEGREES) + dx},${Math.floor(lat / CELL_DEGREES) + dy}`;
  }
}

/** Every how many kilometers a line is checked for places next to it. */
const STEP_KM = 0.025;

/**
 * The waypoints of a line between its ends, in its order: the summits, passes and huts at its high points
 * and the passes and huts it passes. Only places swisstopo names: a high point without one is none.
 */
export function waypointsAlong(
  line: readonly LinePoint[],
  highPoints: readonly HighPoint[],
  ends: readonly LonLat[],
  places: NamedPlaces,
): ImportedPoint[] {
  const waypoints: { km: number; point: ImportedPoint }[] = [];
  // One ID for all the source's routes that pass a place.
  const add = (km: number, { id, kind, name, elevationM, position }: NamedPlace & Pick<ImportedPoint, "kind">) =>
    waypoints.push({ km, point: { externalId: `place-${id}`, kind, name, elevationM, position } });
  for (const top of highPoints) {
    const place = placeAt(top, places);
    if (place && !waypoints.some(({ point }) => point.externalId === `place-${place.id}`)) {
      add(top.km, place);
    }
  }
  const passed = new Map<string, Found<"pass" | "hut"> & { offKm: number }>();
  for (const [i, sample] of samplesAlong(line, STEP_KM).entries()) {
    for (const { place, km: offKm } of places.near(sample, ON_ROUTE_KM, ["pass", "hut"])) {
      if (offKm < (passed.get(place.id)?.offKm ?? Infinity)) {
        passed.set(place.id, { place, km: i * STEP_KM, offKm });
      }
    }
  }
  const taken: { name?: string; position: LonLat }[] = [
    ...ends.map((position) => ({ position })),
    ...waypoints.map(({ point }) => point),
  ];
  // Passes first: a hut on a pass is the same waypoint.
  const inOrder = [...passed.values()].sort(
    (a, b) => Number(a.place.kind === "hut") - Number(b.place.kind === "hut") || a.km - b.km,
  );
  for (const { place, km } of inOrder) {
    const isNew = taken.every(
      (other) =>
        distanceKm(other.position, place.position) > (other.name === place.name ? SAME_NAME_KM : SAME_WAYPOINT_KM),
    );
    if (isNew) {
      taken.push(place);
      add(km, place);
    }
  }
  return waypoints.sort((a, b) => a.km - b.km).map(({ point }) => point);
}

/** The summit, pass or hut at a high point, if swisstopo names one there. */
function placeAt(top: HighPoint, places: NamedPlaces): (NamedPlace & { kind: "summit" | "pass" | "hut" }) | undefined {
  return places
    .near(top.position, HIGH_POINT_KM, ["summit", "pass", "hut"])
    .find(({ place }) => Math.abs(place.elevationM - top.elevationM) <= HIGH_POINT_M)?.place;
}

/** How far the summit, pass or hut of this name is from a place, if it is near. */
export function kmToNamed({ name, position }: { name: string; position: LonLat }, places: NamedPlaces): number | null {
  const names = name.split(" / ");
  const found = places
    .near(position, TARGET_BY_NAME_KM, ["summit", "pass", "hut"])
    .find(({ place }) => names.includes(place.name));
  return found?.km ?? null;
}

/** Whether a target that isn't a hut is a pass or a summit, by the place there; a summit without one. */
export function targetKind(
  target: { name: string; position: LonLat; elevationM: number },
  places: NamedPlaces,
): "pass" | "summit" {
  const near = places.near(target.position, TARGET_BY_NAME_KM, ["summit", "pass"]);
  const names = target.name.split(" / ");
  const found =
    near.find(({ place }) => names.includes(place.name)) ??
    near.find(({ place, km }) => km <= TARGET_KM && Math.abs(place.elevationM - target.elevationM) <= TARGET_M);
  return found?.place.kind === "pass" ? "pass" : "summit";
}

/** An end of a route under the name of the hut, summit, pass or stop there, with its kind; as it is without one. */
export function namedEnd(end: ImportedPlace, places: NamedPlaces): ImportedEnd {
  const [found] = [
    ...places.near(end.position, END_KM, ["hut"]),
    ...places
      .near(end.position, END_KM, ["summit", "pass"])
      .filter(({ place }) => end.elevationM !== null && Math.abs(place.elevationM - end.elevationM) <= TARGET_M),
    ...places.near(end.position, END_STOP_KM, ["stop"]),
  ];
  if (!found) {
    return end;
  }
  const { name, kind } = found.place;
  return kind === "stop" ? { ...end, name } : { ...end, name, placeKind: kind };
}

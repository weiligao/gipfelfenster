import { distanceKm, type LonLat } from "../geo";
import type { ImportedEnd, ImportedLeg, ImportedPlace, ImportedPoint } from "./imported";
import { alongKm, samplesAlong, type LinePoint } from "./line";
import { isLocalPlace, type NamedKind, type PointKind } from "./waypoint-kinds";

/**
 * Finds the waypoints of a route in swisstopo's official names (`src/lib/sources/swissnames/`), by one
 * rule for every source: swisstopo's name for the same place, then the source's own name, and only where the
 * source has none, swisstopo's for whatever is next to it.
 */

export interface NamedPlace {
  id: string;
  kind: NamedKind;
  /** The official one. */
  name: string;
  /** Its names in other languages, and other official ones: «Ofenpass» for the Pass dal Fuorn. */
  otherNames?: readonly string[];
  position: LonLat;
  elevationM: number;
  /** Not swisstopo's: a source's own name and place for it stay. */
  isUnofficial?: true;
}

/** A route passes a point this near its line; a local name may be farther. */
export const ON_ROUTE_KM = 0.1;
export const LOCAL_NAME_KM = 0.2;
/** What is on a route is about as high as it: a peak above the path isn't. */
const SAME_ELEVATION_M = 50;
/** Waypoints nearer to each other than this are one. */
export const SAME_WAYPOINT_KM = 0.2;
/** A source's waypoint is swisstopo's of its kind this near, even if that has another name. */
const OTHER_NAME_KM = 0.05;
/** With its name and elevation, it is so even here: Camptocamp has some summits a few hundred meters off. */
const MISPLACED_KM = 0.5;
const MISPLACED_M = 5;
/** So are places of one name this near: swisstopo has some passes twice, on the road and on the path. */
const SAME_NAME_KM = 1;
/** The highest place of a route is a waypoint when it is this much above every other. */
export const TOP_ABOVE_M = 100;
/** Stops and local names are waypoints only where a route is this far from every other. */
export const MAX_GAP_KM = 3;
/** How far from the middle of such a gap a place may be to fill it. */
const FILL_KM = 1.5;
/** A tour's target is the pass or summit this near, if about as high; one with the target's name may be farther. */
const TARGET_KM = 0.1;
const TARGET_M = 30;
const TARGET_BY_NAME_KM = 0.5;
const TARGET_BY_NAME_M = 60;
/** A tour starts at a hut, summit or pass this near, or else at a stop or lift station within `END_STOP_KM`. */
export const END_KM = 0.1;
export const END_STOP_KM = 0.2;

/** Where several places are one waypoint, the first of these stays. */
const ORDER = ["summit", "pass", "hut", "lift"] as const satisfies NamedKind[];
/** Only where nothing else is near: there are too many of them. */
const FILLERS = ["stop", "place"] as const satisfies NamedKind[];

/** Cells of about 1.1 km by 0.8 km. */
const CELL_DEGREES = 0.01;
const MIN_CELL_KM = 0.7;

const cellOf = ({ lon, lat }: LonLat, dx = 0, dy = 0) =>
  `${Math.floor(lon / CELL_DEGREES) + dx},${Math.floor(lat / CELL_DEGREES) + dy}`;

type Found<Kind extends NamedKind> = { place: NamedPlace & { kind: Kind }; km: number };

const hasKind = <Kind extends NamedKind>(
  place: NamedPlace,
  kinds: readonly Kind[],
): place is NamedPlace & { kind: Kind } => (kinds as readonly NamedKind[]).includes(place.kind);

export class NamedPlaces {
  private readonly cells = new Map<string, NamedPlace[]>();

  constructor(places: readonly NamedPlace[]) {
    for (const place of places) {
      const key = cellOf(place.position);
      const cell = this.cells.get(key);
      if (cell) {
        cell.push(place);
      } else {
        this.cells.set(key, [place]);
      }
    }
  }

  /** The places of these kinds within `km`, the nearest first. */
  near<Kind extends NamedKind>(position: LonLat, km: number, kinds: readonly Kind[]): Found<Kind>[] {
    const found: Found<Kind>[] = [];
    const reach = Math.ceil(km / MIN_CELL_KM);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dy = -reach; dy <= reach; dy++) {
        for (const place of this.cells.get(cellOf(position, dx, dy)) ?? []) {
          if (!hasKind(place, kinds)) {
            continue;
          }
          const away = distanceKm(position, place.position);
          if (away <= km) {
            found.push({ place, km: away });
          }
        }
      }
    }
    return found.sort((a, b) => a.km - b.km);
  }
}

/** Whether a place is about as high as another; a local name stands for its surroundings, above and below. */
const fits = (place: NamedPlace, elevationM: number | null) => place.kind === "place" || asHigh(place, elevationM);

const asHigh = (place: { elevationM: number }, elevationM: number | null, within = SAME_ELEVATION_M) =>
  elevationM === null || Math.abs(place.elevationM - elevationM) <= within;

/** Of the IDs of these places, unlike a source's own. */
const ID_PREFIX = "place-";

const toPoint = ({ id, kind, name, elevationM, position }: NamedPlace): ImportedPoint => ({
  // One ID for all the source's routes that pass a place.
  externalId: `${ID_PREFIX}${id}`,
  kind,
  name,
  elevationM,
  position,
});

/** A waypoint a route already has: its ends, and the points its source gives. */
type Known = Pick<ImportedPlace, "name" | "position" | "elevationM"> & { kind?: PointKind };

/** Every how many kilometers a line is checked for places next to it, and for gaps. */
const STEP_KM = 0.025;
const GAP_STEPS = 4;

/**
 * The waypoints swisstopo names along a line, besides those it already has (`known`), with how far
 * along it they are: the summits, passes, huts and lift stations it passes; its highest
 * place where it is well above all of them; and stops or else local names where it is far from these.
 * `own` are the source's waypoints that aren't swisstopo's: another place next to one of them is still a waypoint.
 */
export function waypointsAlong(
  line: readonly LinePoint[],
  known: readonly Known[],
  places: NamedPlaces,
  own: readonly Known[] = [],
): { km: number; point: ImportedPoint }[] {
  const samples = samplesAlong(line, STEP_KM).map((place, i) => ({ place, km: i * STEP_KM }));
  const passed = new Map<string, { place: NamedPlace; km: number; offKm: number }>();
  for (const { place: sample, km } of samples) {
    for (const { place, km: offKm } of places.near(sample, LOCAL_NAME_KM, [...ORDER, ...FILLERS])) {
      const reach = place.kind === "place" ? LOCAL_NAME_KM : ON_ROUTE_KM;
      if (offKm > reach || !asHigh(place, sample.elevationM)) {
        continue;
      }
      if (offKm < (passed.get(place.id)?.offKm ?? Infinity)) {
        passed.set(place.id, { place, km, offKm });
      }
    }
  }

  const taken: Known[] = [...known, ...own];
  const waypoints: { km: number; point: ImportedPoint }[] = [];
  const add = (km: number, point: ImportedPoint) => {
    taken.push(point);
    waypoints.push({ km, point });
  };
  const rank = ({ kind }: NamedPlace) => (ORDER as readonly NamedKind[]).indexOf(kind);
  const inOrder = [...passed.values()]
    .filter(({ place }) => rank(place) >= 0)
    .sort((a, b) => rank(a.place) - rank(b.place) || a.km - b.km);
  for (const { place, km } of inOrder) {
    const isNew = taken.every((other) => {
      const km = distanceKm(other.position, place.position);
      if (sameName(other, place)) {
        return km > SAME_NAME_KM;
      }
      return own.includes(other) ? !isSimilar(other, place) : km > SAME_WAYPOINT_KM;
    });
    if (isNew) {
      add(km, toPoint(place));
    }
  }

  const top = topOf(line, taken);
  if (top) {
    add(top.km, topPoint(top.place, places));
  }

  const gaps = samples
    .filter((_, i) => i % GAP_STEPS === 0)
    .map(({ place }) => ({ place, km: Math.min(...taken.map((other) => distanceKm(other.position, place))) }));
  const fillers = [...passed.values()].filter(({ place }) => rank(place) < 0);
  for (;;) {
    const farthest = gaps.reduce((a, b) => (b.km > a.km ? b : a), { place: gaps[0]?.place, km: 0 });
    if (!farthest.place || farthest.km <= MAX_GAP_KM) {
      break;
    }
    const middle = farthest.place;
    const [filler] = fillers
      .map((found) => ({ ...found, away: distanceKm(found.place.position, middle) }))
      .filter(({ away }) => away <= FILL_KM)
      .sort((a, b) => Number(a.place.kind === "place") - Number(b.place.kind === "place") || a.away - b.away);
    if (filler) {
      add(filler.km, toPoint(filler.place));
    }
    // Without one the gap stays, and the next is looked at.
    const covered = filler?.place.position ?? middle;
    for (const gap of gaps) {
      gap.km = Math.min(gap.km, distanceKm(covered, gap.place));
    }
  }
  return waypoints.sort((a, b) => a.km - b.km);
}

/** The highest place of a line, if it is well above every waypoint; null on a line without elevations. */
function topOf(line: readonly LinePoint[], waypoints: readonly Known[]): { place: LinePoint; km: number } | null {
  const highest = Math.max(...waypoints.map(({ elevationM }) => elevationM ?? -Infinity));
  const elevations = line.map(({ elevationM }) => elevationM ?? -Infinity);
  // Not `Math.max(...elevations)`: a line can have more vertices than a call has room for.
  const topM = elevations.reduce((a, b) => Math.max(a, b), -Infinity);
  const index = elevations.indexOf(topM);
  const place = line[index];
  if (!place || topM <= highest + TOP_ABOVE_M) {
    return null;
  }
  // A summit or pass right there is the highest place, and the line's elevation is wrong: the Piz Lunghin's by 200 m.
  const isThere = waypoints.some(
    ({ kind, position }) => (kind === "summit" || kind === "pass") && distanceKm(position, place) <= SAME_WAYPOINT_KM,
  );
  return isThere ? null : { place, km: alongKm(line)[index] ?? 0 };
}

/** The waypoint at a route's highest place: swisstopo's point there, else the place itself, with the local name if it has one. */
function topPoint({ lon, lat, elevationM }: LinePoint, places: NamedPlaces): ImportedPoint {
  const near = places
    .near({ lon, lat }, LOCAL_NAME_KM, [...ORDER, ...FILLERS])
    .filter(({ place }) => fits(place, elevationM))
    .map(({ place }) => place);
  const point = near.find(({ kind }) => kind !== "place");
  if (point) {
    return toPoint(point);
  }
  return {
    externalId: `top-${lon.toFixed(4)}-${lat.toFixed(4)}`,
    kind: "top",
    name: near[0]?.name ?? "",
    elevationM,
    position: { lon, lat },
  };
}

/**
 * Whether a tour has a hut only because of the unofficial places: as a waypoint, or there at its start or end. A source's
 * own hut doesn't count, as it is one without them.
 */
export function gainsHut({ points, accessPoints }: Pick<ImportedLeg, "points" | "accessPoints">, places: NamedPlaces) {
  const isUnofficial = ({ position }: ImportedPlace, km: number) =>
    places.near(position, km, ["hut"])[0]?.place.isUnofficial === true;
  return (
    points.some((point) => point.externalId.startsWith(ID_PREFIX) && point.kind === "hut" && isUnofficial(point, 0)) ||
    accessPoints.some((end) => end.placeKind === "hut" && isUnofficial(end, END_KM))
  );
}

/** The parts of a name: «Hohtürli / Dündepass», «Elm, Station», «Arosa (Mittelstation)». */
export const partsOf = (name: string) =>
  name
    .toLowerCase()
    .split(/[/,()]| [–-] /)
    .map((part) => part.trim())
    .filter((part) => part !== "");

type Named = Pick<NamedPlace, "name" | "otherNames">;

const namesOf = ({ name, otherNames = [] }: Named) => [name, ...otherNames];

/** Whether two places share a name, also one of their other names. */
export function sameName(a: Named, b: Named): boolean {
  const others = namesOf(b).flatMap(partsOf);
  return namesOf(a)
    .flatMap(partsOf)
    .some((part) => others.includes(part));
}

/**
 * The one of a place's names that a source uses, however spelled, else the official one. Only for what belongs to one
 * tour: a waypoint that several tours share has one name for all, the official one.
 */
function nameFor(place: NamedPlace, source: { name: string }): string {
  const names = namesOf(place);
  return (
    names.find((name) => sameName({ name }, source)) ?? names.find((name) => alike({ name }, source)) ?? place.name
  );
}

const lettersOf = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\b(sac|cas)\b/g, "")
    .replace(/[^a-z]/g, "");

/** How many letters have to change to turn one word into the other. */
export function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const changed = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(changed, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/** The share of letters two names may differ by and still be one: «Rothore» and «Rothorn», «Cabane des Dix» with its «CAS». */
export const SPELLING = 0.3;

/** Whether two names are spellings of one, or one is part of the other. */
function alike(a: Named, b: Named): boolean {
  const spellings = (place: Named) =>
    namesOf(place)
      .flatMap((name) => [name, ...partsOf(name)])
      .map(lettersOf)
      .filter(({ length }) => length > 2);
  return spellings(a).some((one) =>
    spellings(b).some(
      (other) =>
        one.includes(other) ||
        other.includes(one) ||
        lettersApart(one, other) <= SPELLING * Math.max(one.length, other.length),
    ),
  );
}

/** Whether two places are most likely one: next to each other, or near with spellings of one name. */
export function isSimilar(a: Named & Pick<Known, "position">, b: Named & Pick<Known, "position">): boolean {
  const km = distanceKm(a.position, b.position);
  return km <= OTHER_NAME_KM || (km <= SAME_WAYPOINT_KM && alike(a, b));
}

/**
 * The point of swisstopo's that is a source's summit, pass or hut: of the same kind and with its name, however
 * spelled, or at the same spot under another name. Farther away, another name is most likely a neighbor's, and
 * only the same name at the same elevation is still the same place. A place that is none of these is swisstopo's
 * point of any kind that is most likely the same: «Stoos» is the lift station there.
 */
export function officialPoint(point: ImportedPoint, places: NamedPlaces): ImportedPoint | null {
  const { kind } = point;
  const officialNear = <Kind extends NamedKind>(km: number, kinds: readonly Kind[]) =>
    places.near(point.position, km, kinds).filter(({ place }) => !place.isUnofficial);
  if (isLocalPlace(kind)) {
    const there = officialNear(SAME_WAYPOINT_KM, ORDER).find(
      ({ place }) => isSimilar(place, point) && asHigh(place, point.elevationM),
    );
    return there ? toPoint(there.place) : null;
  }
  if (kind !== "summit" && kind !== "pass" && kind !== "hut") {
    return null;
  }
  const near = officialNear(SAME_WAYPOINT_KM, [kind]);
  const found =
    near.find(({ place }) => sameName(place, point)) ??
    (point.elevationM === null
      ? undefined
      : officialNear(MISPLACED_KM, [kind]).find(
          ({ place }) => sameName(place, point) && asHigh(place, point.elevationM, MISPLACED_M),
        )) ??
    near.find(({ place }) => alike(place, point)) ??
    near.find(({ place, km }) => km <= OTHER_NAME_KM && asHigh(place, point.elevationM));
  return found ? toPoint(found.place) : null;
}

/** A name's spellings: «Britanniahütte SAC», and each of «Rauflihore / Rauflihorn (BE)» without what tells it apart. */
const spellingsOf = (name: string) =>
  name
    .replace(/\(.*?\)/g, "")
    .split("/")
    .map(lettersOf)
    .filter((letters) => letters !== "");

/** The summit, pass or hut with a target's name and elevation that is nearest to a line, if one is near, under that name. */
export function namedTarget(
  target: { name: string; elevationM: number },
  line: readonly LonLat[],
  places: NamedPlaces,
): NamedPlace | null {
  const names = spellingsOf(target.name);
  const isTargets = (name: string) => spellingsOf(name).some((spelling) => names.includes(spelling));
  const [nearest] = line
    .flatMap((position) => places.near(position, TARGET_BY_NAME_KM, ["summit", "pass", "hut"]))
    .filter(({ place }) => asHigh(place, target.elevationM, TARGET_BY_NAME_M) && namesOf(place).some(isTargets))
    .sort((a, b) => a.km - b.km);
  return nearest ? { ...nearest.place, name: namesOf(nearest.place).find(isTargets) ?? nearest.place.name } : null;
}

/** The places within `km` of any of `around` that a route's title may mean by `name`. */
export function ofName(name: string, around: readonly LonLat[], km: number, places: NamedPlaces): NamedPlace[] {
  const spellings = (text: string) =>
    [text, text.replace(/\(.*?\)/g, ""), ...partsOf(text)].map(lettersOf).filter(({ length }) => length > 2);
  const names = spellings(name);
  const found = around
    .flatMap((position) => places.near(position, km, [...ORDER, ...FILLERS]))
    .map(({ place }) => place)
    .filter((place) => spellings(place.name).some((spelling) => names.includes(spelling)));
  return [...new Set(found)];
}

/** Whether a target that isn't a hut is a pass or a summit, by the place there; a summit without one. */
export function targetKind(
  target: { name: string; position: LonLat; elevationM: number },
  places: NamedPlaces,
): "pass" | "summit" {
  const near = places.near(target.position, TARGET_BY_NAME_KM, ["summit", "pass"]);
  const names = target.name.split(" / ");
  const found =
    near.find(({ place }) => namesOf(place).some((name) => names.includes(name))) ??
    near.find(({ place, km }) => km <= TARGET_KM && asHigh(place, target.elevationM, TARGET_M));
  return found?.place.kind === "pass" ? "pass" : "summit";
}

/** What an import calls an end its source has no name for. */
export const UNNAMED = { start: "Start", end: "Ende" } as const;

const isUnnamed = ({ name }: { name: string }) => name === UNNAMED.start || name === UNNAMED.end;

/**
 * An end of a route under swisstopo's name for it: of the place that has the source's name (`end.name`), however
 * spelled if it is a hut or summit, else of the pass, stop or lift station there. An inn or local name next to it is
 * mostly another place, as «Zentrum» in Arosa, so then the source's name stays. Of a place with several names it has
 * the source's: «Ofenpass», not «Pass dal Fuorn». Only an end without one is named after
 * whatever is there: the hut, else the summit or pass, the stop or lift station, the local name.
 */
export function namedEnd(end: ImportedPlace, places: NamedPlaces): ImportedEnd {
  const near = <Kind extends NamedKind>(km: number, kinds: readonly Kind[]) =>
    places
      .near(end.position, km, kinds)
      .map(({ place }) => place)
      .filter((place) => fits(place, end.elevationM));
  const found = [
    ...near(END_KM, ["hut"]),
    ...near(END_KM, ["summit", "pass"]),
    ...near(END_STOP_KM, ["stop", "lift"]),
    ...near(LOCAL_NAME_KM, ["place"]),
  ];
  const [first] = found;
  if (!first) {
    return end;
  }
  const same =
    found.find((place) => sameName(place, end)) ??
    found.find((place) => ["hut", "summit"].includes(place.kind) && alike(place, end)) ??
    found.find(({ kind }) => kind === "pass" || kind === "stop" || kind === "lift");
  const place = isUnnamed(end) ? first : same;
  const keepsName = !place || (place.isUnofficial && !isUnnamed(end));
  return {
    ...end,
    name: keepsName ? end.name : nameFor(place, end),
    // What is there, also under the source's name: the Klein Matterhorn's restaurant tells that a stop 2 km away isn't its.
    placeKind: (place ?? first).kind,
    // Abroad the elevation model has no elevation for it, but the place has.
    elevationM: end.elevationM ?? (place ?? first).elevationM,
  };
}

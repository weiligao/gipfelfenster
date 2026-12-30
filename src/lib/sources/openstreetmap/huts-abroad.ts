import { z } from "zod";
import { distanceKm, type LonLat } from "../../geo";
import { isSimilar, SAME_WAYPOINT_KM, type NamedPlace, type NamedPlaces } from "../../tours/named-places";
import { elementsOf, HUT_AREA, hutSchema, MOUNTAIN_HUTS, positionOf } from "./huts";

/**
 * The mountain huts beyond the border, where swissNAMES3D has almost none. A job of their own stores them
 * (`src/server/places/huts-abroad.ts`), so no import depends on an Overpass server.
 */

/**
 * One that is closed to the public (`access=no`) or given up is no hut to a visitor. `access=private` stays: in December
 * 2026 most of the 12 were club huts with a key to fetch.
 */
export const HUTS_ABROAD_QUERY = [
  "[out:json][timeout:60];",
  'area["ISO3166-1"="CH"][admin_level=2]->.ch;',
  `(nwr${MOUNTAIN_HUTS}[access!=no][abandoned!=yes]${HUT_AREA};-nwr(area.ch)${MOUNTAIN_HUTS};);`,
  "out center tags;",
].join("");

export interface HutAbroad extends LonLat {
  /** OpenStreetMap's type and number: "way/123". */
  id: string;
  name: string;
  /** By swisstopo's model, as many huts have none in OpenStreetMap. */
  elevationM: number;
}

const elementSchema = hutSchema.extend({ type: z.string(), id: z.number() });

/** As a place on a tour. */
export const hutPlace = ({ id, name, lon, lat, elevationM }: HutAbroad): NamedPlace => ({
  id: `osm-${id}`,
  kind: "hut",
  name,
  position: { lon, lat },
  elevationM,
  isUnofficial: true,
});

/**
 * swisstopo has 8 of the huts abroad (December 2026). Overpass leaves out a country's outline, without an error, while
 * its server rebuilds it: then the Swiss huts are in the answer too, and swisstopo has 400.
 */
const MAX_OFFICIAL = 50;

export interface HutsAbroad {
  /** Without their elevations, which come from swisstopo's model. */
  huts: Omit<HutAbroad, "elevationM">[];
  /** Those left out: without a name, and those swisstopo has. */
  unnamed: number;
  official: number;
}

/** The huts of an answer to `HUTS_ABROAD_QUERY` that aren't in swisstopo's names. */
export function parseHutsAbroad(answer: unknown, places: NamedPlaces): HutsAbroad {
  const result: HutsAbroad = { huts: [], unnamed: 0, official: 0 };
  for (const { type, id, tags, ...element } of elementsOf(answer, elementSchema)) {
    const position = positionOf(element);
    if (!tags.name || !position) {
      result.unnamed++;
    } else if (
      places
        .near(position, SAME_WAYPOINT_KM, ["hut"])
        .some(({ place }) => isSimilar(place, { name: tags.name ?? "", position }))
    ) {
      result.official++;
    } else {
      result.huts.push({ id: `${type}/${id}`, name: tags.name, ...position });
    }
  }
  if (result.official > MAX_OFFICIAL) {
    throw new Error(`swisstopo has ${result.official} of the huts: the answer isn't only those abroad`);
  }
  return result;
}

/**
 * How many of the last run's huts must be left: with fewer, the answer has only a part of them. In December 2026 a
 * refresh after some weeks had the same 381.
 */
const MIN_KEPT = 0.9;

export interface HutChanges {
  added: string[];
  removed: string[];
  renamed: string[];
  moved: string[];
}

/** Farther than a corrected outline moves a hut's center. */
const MOVED_KM = 0.1;

/** What a run changes, by name, for its summary: anyone can edit OpenStreetMap. Throws when too few huts are left. */
export function hutChanges(before: readonly HutAbroad[], after: readonly HutAbroad[]): HutChanges {
  if (after.length < before.length * MIN_KEPT) {
    throw new Error(`Only ${after.length} huts abroad, ${before.length} before`);
  }
  const old = new Map(before.map((hut) => [hut.id, hut]));
  const ids = new Set(after.map(({ id }) => id));
  const stayed = after.flatMap((hut) => {
    const was = old.get(hut.id);
    return was ? [{ hut, was }] : [];
  });
  return {
    added: after.filter(({ id }) => !old.has(id)).map(({ name }) => name),
    removed: before.filter(({ id }) => !ids.has(id)).map(({ name }) => name),
    renamed: stayed.filter(({ hut, was }) => hut.name !== was.name).map(({ hut, was }) => `${was.name} → ${hut.name}`),
    moved: stayed.filter(({ hut, was }) => distanceKm(hut, was) > MOVED_KM).map(({ hut }) => hut.name),
  };
}

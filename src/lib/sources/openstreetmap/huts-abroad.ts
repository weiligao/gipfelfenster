import { z } from "zod";
import { isSimilar, SAME_WAYPOINT_KM, type NamedPlace, type NamedPlaces } from "../../tours/named-places";
import { elementsOf, HUT_AREA, hutSchema, MOUNTAIN_HUTS, positionOf } from "./huts";
import file from "./huts-abroad.json";

/**
 * The mountain huts beyond the border, where swissNAMES3D has almost none. They come from a file in the repo, so no
 * import depends on an Overpass server; `scripts/update-huts-abroad.ts` writes it.
 */

/** One that is closed to the public (`access=no`) is no hut to a visitor. */
export const HUTS_ABROAD_QUERY = [
  "[out:json][timeout:60];",
  'area["ISO3166-1"="CH"][admin_level=2]->.ch;',
  `(nwr${MOUNTAIN_HUTS}[access!=no]${HUT_AREA};-nwr(area.ch)${MOUNTAIN_HUTS};);`,
  "out center tags;",
].join("");

const hutAbroadSchema = z.object({
  /** OpenStreetMap's type and number: "way/123". */
  id: z.string().regex(/^(node|way|relation)\/\d+$/),
  name: z.string().min(1),
  lon: z.number(),
  lat: z.number(),
  /** By swisstopo's model, as many huts have none in OpenStreetMap. */
  elevationM: z.number(),
});
export type HutAbroad = z.infer<typeof hutAbroadSchema>;

const elementSchema = hutSchema.extend({ type: z.string(), id: z.number() });

const toPlace = ({ id, name, lon, lat, elevationM }: HutAbroad): NamedPlace => ({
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
  // In a fixed order, so a refresh shows only what changed.
  result.huts.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  return result;
}

/** The huts of the file, as places on a tour. */
export const hutsAbroad = (): NamedPlace[] => z.array(hutAbroadSchema).parse(file).map(toPlace);

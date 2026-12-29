import { z } from "zod";
import { websiteUrl, type WebsiteEntry } from "../../places/links";

/** Huts and inns with a website in OpenStreetMap, as an Overpass server answers `HUTS_QUERY`. */

/** With an address in one of the tags `websiteOf` reads. */
export const WITH_WEBSITE = `[~"^(website|contact:website|url)$"~"."]`;

/**
 * Mountain huts in Switzerland and a little beyond, where tours lead too, and the inns within it: swisstopo calls every
 * remote inn a hut, and in OpenStreetMap these are hotels, restaurants and so on.
 */
export const HUTS_QUERY = [
  "[out:json][timeout:60];",
  'area["ISO3166-1"="CH"][admin_level=2]->.ch;',
  "(",
  `nwr[tourism~"^(alpine_hut|wilderness_hut)$"][name]${WITH_WEBSITE}(45.7,5.9,47.9,10.6);`,
  `nwr(area.ch)[tourism~"^(hotel|guest_house|chalet|hostel)$"][name]${WITH_WEBSITE};`,
  `nwr(area.ch)[amenity~"^(restaurant|cafe|bar|pub|fast_food|shelter)$"][name]${WITH_WEBSITE};`,
  ");",
  "out center tags;",
].join("");

const pointSchema = z.object({ lat: z.number(), lon: z.number() });
const hutSchema = z.object({
  lat: z.number().optional(),
  lon: z.number().optional(),
  /** Of a building's outline. */
  center: pointSchema.optional(),
  tags: z.record(z.string(), z.string()),
});

/** The elements of an answer. One that stops short, e.g. after a timeout, says why in `remark`; its status is 200 all the same. */
export function elementsOf<Element>(answer: unknown, element: z.ZodType<Element>): Element[] {
  const { remark, elements } = z.object({ remark: z.string().optional(), elements: z.array(element) }).parse(answer);
  if (remark) {
    throw new Error(`OpenStreetMap: ${remark}`);
  }
  return elements;
}

export const websiteOf = (tags: Record<string, string>) => tags.website ?? tags["contact:website"] ?? tags.url;

export function parseHuts(answer: unknown): WebsiteEntry[] {
  return elementsOf(answer, hutSchema).flatMap(({ lat, lon, center, tags }) => {
    const position = pointSchema.safeParse(center ?? { lat, lon }).data;
    const url = websiteUrl(websiteOf(tags));
    return position && url && tags.name ? [{ name: tags.name, position, url }] : [];
  });
}

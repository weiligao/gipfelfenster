import { z } from "zod";
import { websiteUrl, type WebsiteEntry } from "../../places/links";

/** Huts and inns with a website in OpenStreetMap, as an Overpass server answers `HUTS_QUERY`. */

const WITH_WEBSITE = `[name][~"^(website|contact:website|url)$"~"."]`;

/**
 * Mountain huts in Switzerland and a little beyond, where tours lead too, and the inns within it: swisstopo calls every
 * remote inn a hut, and in OpenStreetMap these are hotels, restaurants and so on.
 */
export const HUTS_QUERY = [
  "[out:json][timeout:60];",
  'area["ISO3166-1"="CH"][admin_level=2]->.ch;',
  "(",
  `nwr[tourism~"^(alpine_hut|wilderness_hut)$"]${WITH_WEBSITE}(45.7,5.9,47.9,10.6);`,
  `nwr(area.ch)[tourism~"^(hotel|guest_house|chalet|hostel)$"]${WITH_WEBSITE};`,
  `nwr(area.ch)[amenity~"^(restaurant|cafe|bar|pub|fast_food|shelter)$"]${WITH_WEBSITE};`,
  ");",
  "out center tags;",
].join("");

const pointSchema = z.object({ lat: z.number(), lon: z.number() });
const answerSchema = z.object({
  /** Says why an answer stops short, e.g. after a timeout; the status is 200 all the same. */
  remark: z.string().optional(),
  elements: z.array(
    z.object({
      lat: z.number().optional(),
      lon: z.number().optional(),
      /** Of a building's outline. */
      center: pointSchema.optional(),
      tags: z.record(z.string(), z.string()),
    }),
  ),
});

export function parseHuts(answer: unknown): WebsiteEntry[] {
  const { remark, elements } = answerSchema.parse(answer);
  if (remark) {
    throw new Error(`OpenStreetMap: ${remark}`);
  }
  return elements.flatMap(({ lat, lon, center, tags }) => {
    const position = pointSchema.safeParse(center ?? { lat, lon }).data;
    const url = websiteUrl(tags.website ?? tags["contact:website"] ?? tags.url);
    return position && url && tags.name ? [{ name: tags.name, position, url }] : [];
  });
}

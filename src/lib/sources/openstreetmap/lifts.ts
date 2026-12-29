import { z } from "zod";
import type { LiftWebsite } from "../../places/lifts";
import { websiteUrl } from "../../places/links";
import { elementsOf, WITH_WEBSITE, websiteOf } from "./huts";

/** Lifts and their stations with a website in OpenStreetMap, as an Overpass server answers `LIFTS_QUERY`. */
export const LIFTS_QUERY = [
  "[out:json][timeout:60];",
  'area["ISO3166-1"="CH"][admin_level=2]->.ch;',
  "(",
  `way(area.ch)[aerialway~"^(cable_car|gondola|mixed_lift|chair_lift)$"]${WITH_WEBSITE};`,
  `way(area.ch)[railway=funicular]${WITH_WEBSITE};`,
  `nwr(area.ch)[aerialway=station]${WITH_WEBSITE};`,
  ");",
  "out geom tags;",
].join("");

const pointSchema = z.object({ lat: z.number(), lon: z.number() });
const liftSchema = z.object({
  lat: z.number().optional(),
  lon: z.number().optional(),
  /** Of a line or a building's outline. */
  geometry: z.array(pointSchema.nullable()).optional(),
  tags: z.record(z.string(), z.string()),
});

/** Sites that describe a lift and aren't its company's. */
const NOT_ITS_OWN = /(^|\.)(bergbahnen\.org|wikipedia\.org|youtube\.com|youtu\.be)$/;

export function parseLifts(answer: unknown): LiftWebsite[] {
  return elementsOf(answer, liftSchema).flatMap(({ lat, lon, geometry, tags }) => {
    const url = websiteUrl(websiteOf(tags));
    if (!url || NOT_ITS_OWN.test(new URL(url).hostname)) {
      return [];
    }
    const ends = geometry ? [geometry[0], geometry.at(-1)] : [{ lat, lon }];
    return ends.flatMap((end) => {
      const position = pointSchema.safeParse(end).data;
      return position ? [{ position, url }] : [];
    });
  });
}

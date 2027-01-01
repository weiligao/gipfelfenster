import { z } from "zod";
import { SKI_STYLES, type SkiStyle } from "../../ski-styles";

/**
 * Reads the styles of SchweizMobil's cross-country trails from Switzerland Tourism's API (MySwitzerland), which has them
 * from SchweizMobil: its own open file lacks them.
 */

const STYLES = "routetypescrosscountryskiing";

const pageSchema = z.object({
  meta: z.object({ page: z.object({ totalPages: z.number().int() }) }),
  data: z.array(
    z.object({
      switzerlandMobility: z.object({
        /** SchweizMobil's number of the trail. */
        route: z.number().int(),
      }),
      classification: z.array(
        z.object({ name: z.string(), values: z.array(z.object({ name: z.string() })).optional() }),
      ),
    }),
  ),
});

/** One page of the answer: each trail's styles by its number, and how many pages there are. Throws on a style it doesn't know. */
export function parseSkiStyles(body: unknown): { pages: number; styles: [number: string, styles: SkiStyle[]][] } {
  const { meta, data } = pageSchema.parse(body);
  return {
    pages: meta.page.totalPages,
    styles: data.map(({ switzerlandMobility, classification }) => {
      const stated = z
        .array(z.enum(SKI_STYLES))
        .parse(classification.find(({ name }) => name === STYLES)?.values?.map(({ name }) => name) ?? []);
      return [String(switzerlandMobility.route), SKI_STYLES.filter((style) => stated.includes(style))];
    }),
  };
}

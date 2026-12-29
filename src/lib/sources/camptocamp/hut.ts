import { z } from "zod";
import { webMercatorToLonLat } from "../../geo";
import { websiteUrl, type NamedPosition } from "../../places/links";
import { pointSchema } from "./point";

/** Camptocamp's huts: the listing has their names and positions, only a hut's own record its website. */

export const HUT_TYPES = ["hut", "gite", "shelter", "bivouac"] as const;

export interface CamptocampHut extends NamedPosition {
  id: string;
}

const listSchema = z.object({
  total: z.number(),
  documents: z.array(
    z.object({
      document_id: z.number().int(),
      locales: z.array(z.object({ title: z.string() })),
      geometry: z.object({ geom: pointSchema.nullish() }).nullish(),
    }),
  ),
});

/** A page of the listing; `count` includes the huts without a position. */
export function parseHutList(page: unknown): { total: number; count: number; huts: CamptocampHut[] } {
  const { total, documents } = listSchema.parse(page);
  const huts = documents.flatMap(({ document_id, locales, geometry }) => {
    const name = locales[0]?.title;
    const geom = geometry?.geom;
    return name && geom ? [{ id: String(document_id), name, position: webMercatorToLonLat(geom.coordinates) }] : [];
  });
  return { total, count: documents.length, huts };
}

/** The website in a hut's record; null without one, or where it is only the hut's page at the SAC, which has its own source. */
export function hutWebsite(record: unknown): string | null {
  const url = websiteUrl(z.object({ url: z.string().nullish() }).parse(record).url);
  return url && /(^|\.)sac-cas\.ch$/.test(new URL(url).hostname) ? null : url;
}

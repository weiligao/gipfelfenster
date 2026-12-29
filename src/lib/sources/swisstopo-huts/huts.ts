import { z } from "zod";
import { lv95ToLonLat } from "../../geo";
import { websiteUrl, type WebsiteEntry } from "../../places/links";
import { readPoint } from "../geopackage";

/**
 * The huts with a page at the SAC, in swisstopo's file of winter accommodation, made with the SAC. About a third of
 * its huts have no page.
 */
const rowSchema = z.object({ name: z.string(), url_sac_de: z.string(), geom: z.instanceof(Uint8Array) });

export function parseSacHuts(rows: readonly unknown[]): WebsiteEntry[] {
  return rows.flatMap((row) => {
    const { name, url_sac_de, geom } = rowSchema.parse(row);
    const url = websiteUrl(url_sac_de);
    return url ? [{ name, position: lv95ToLonLat(readPoint(geom)), url }] : [];
  });
}

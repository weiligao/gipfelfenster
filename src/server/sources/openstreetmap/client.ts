import "server-only";
import type { WebsiteEntry } from "@/lib/places/links";
import { HUTS_QUERY, parseHuts } from "@/lib/sources/openstreetmap/huts";
import { getWithRetry, type GetOptions } from "../http";

/** The Swiss OpenStreetMap association's Overpass server: Switzerland with a strip around it, a few days old. */
const API = "https://overpass.osm.ch/api/interpreter";
const USER_AGENT = "Gipfelfenster places (+https://github.com/weiligao/gipfelfenster)";

/** One request, 9 MB, about 30 s. */
export async function fetchOsmHuts(options: Omit<GetOptions, "userAgent"> = {}): Promise<WebsiteEntry[]> {
  const response = await getWithRetry(`${API}?${new URLSearchParams({ data: HUTS_QUERY })}`, {
    ...options,
    userAgent: USER_AGENT,
  });
  if (!response) {
    throw new Error(`${API} not found`);
  }
  return parseHuts(await response.json());
}

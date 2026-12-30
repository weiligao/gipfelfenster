import "server-only";
import type { LiftWebsite } from "@/lib/places/lifts";
import type { WebsiteEntry } from "@/lib/places/links";
import { HUTS_QUERY, parseHuts } from "@/lib/sources/openstreetmap/huts";
import { HUTS_ABROAD_QUERY, parseHutsAbroad, type HutsAbroad } from "@/lib/sources/openstreetmap/huts-abroad";
import { LIFTS_QUERY, parseLifts } from "@/lib/sources/openstreetmap/lifts";
import { parseViaFerratas, VIA_FERRATAS_QUERY, type GradedFerrata } from "@/lib/sources/openstreetmap/via-ferratas";
import type { NamedPlaces } from "@/lib/tours/named-places";
import { getWithRetry } from "../http";

/** The Swiss OpenStreetMap association's Overpass server: Switzerland with a strip around it, a few days old. */
const API = "https://overpass.osm.ch/api/interpreter";
const USER_AGENT = "Gipfelfenster places (+https://github.com/weiligao/gipfelfenster)";

async function query(data: string): Promise<unknown> {
  const response = await getWithRetry(`${API}?${new URLSearchParams({ data })}`, { userAgent: USER_AGENT });
  if (!response) {
    throw new Error(`${API} not found`);
  }
  return response.json();
}

/** One request, 9 MB, about 30 s. */
export const fetchOsmHuts = async (): Promise<WebsiteEntry[]> => parseHuts(await query(HUTS_QUERY));

export const fetchOsmLifts = async (): Promise<LiftWebsite[]> => parseLifts(await query(LIFTS_QUERY));

/** Only for `scripts/update-huts-abroad.ts`; `places` are swisstopo's. */
export const fetchHutsAbroad = async (places: NamedPlaces): Promise<HutsAbroad> =>
  parseHutsAbroad(await query(HUTS_ABROAD_QUERY), places);

/** One request, 0.3 MB. */
export const fetchGradedFerratas = async (): Promise<GradedFerrata[]> =>
  parseViaFerratas(await query(VIA_FERRATAS_QUERY));

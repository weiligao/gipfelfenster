import "server-only";
import { WILDLIFE_LAYERS, type WildlifeZone } from "@/lib/notices/wildlife";
import { allFeatures } from "@/server/sources/geo-admin/identify";

const USER_AGENT = "Gipfelfenster wildlife zones pipeline (+https://github.com/weiligao/gipfelfenster)";

/** Every wildlife rest zone or federal game reserve, with the ways through them. */
export const fetchWildlifeZones = (kind: WildlifeZone["kind"]): Promise<unknown[]> =>
  allFeatures(WILDLIFE_LAYERS[kind], { userAgent: USER_AGENT });

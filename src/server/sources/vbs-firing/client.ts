import "server-only";
import { FIRING_LAYER } from "@/lib/sources/vbs-firing/zones";
import { allFeatures } from "@/server/sources/geo-admin/identify";

const USER_AGENT = "Gipfelfenster firing notices pipeline (+https://github.com/weiligao/gipfelfenster)";

/** Every danger zone of the army's firing ranges with its notices. */
export const fetchFiringZones = (): Promise<unknown[]> => allFeatures(FIRING_LAYER, { userAgent: USER_AGENT });

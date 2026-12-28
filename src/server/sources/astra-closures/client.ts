import "server-only";
import type { TrailNetwork } from "@/lib/notices/closures";
import { CLOSURE_LAYERS } from "@/lib/sources/astra-closures/closures";
import { allFeatures } from "@/server/sources/geo-admin/identify";
import type { GetOptions } from "@/server/sources/http";

const USER_AGENT = "Gipfelfenster closures pipeline (+https://github.com/weiligao/gipfelfenster)";

export interface ClosureClient {
  /** Every closure and detour on a network, as the API returns them. */
  features(network: TrailNetwork): Promise<unknown[]>;
}

export function createClosureClient(options: Omit<GetOptions, "userAgent"> = {}): ClosureClient {
  return { features: (network) => allFeatures(CLOSURE_LAYERS[network], { ...options, userAgent: USER_AGENT }) };
}

import "server-only";
import { MEASUREMENT_API, SLF_NETWORKS, type SlfNetwork } from "@/lib/sources/slf/measurements";
import { getWithRetry, type GetOptions } from "@/server/sources/http";

/**
 * SLF measurement API client for the snow run (GitHub Actions only, never the app): per network
 * one request for the stations and one for all of their measurements of the last 24 hours.
 */

const USER_AGENT = "Gipfelfenster snow pipeline (+https://github.com/weiligao/gipfelfenster)";

export interface SlfMeasurementClient {
  stations(network: SlfNetwork): Promise<unknown>;
  measurements(network: SlfNetwork): Promise<unknown>;
}

export function createSlfMeasurementClient(options: Omit<GetOptions, "userAgent"> = {}): SlfMeasurementClient {
  const get = async (path: string) => {
    const url = `${MEASUREMENT_API}/${path}`;
    const response = await getWithRetry(url, { ...options, userAgent: USER_AGENT });
    if (response === null) {
      throw new Error(`SLF has no ${url}`);
    }
    return (await response.json()) as unknown;
  };
  return {
    stations: (network) => get(`${SLF_NETWORKS[network]}/stations`),
    measurements: (network) => get(`${SLF_NETWORKS[network]}/measurements`),
  };
}

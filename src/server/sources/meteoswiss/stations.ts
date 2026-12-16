import "server-only";
import type { METEOSWISS_NETWORKS } from "@/lib/sources/meteoswiss/stations";
import { inventoryUrl, stationDataUrl, stationListUrl } from "@/lib/sources/meteoswiss/stations";
import { getWithRetry, type GetOptions } from "@/server/sources/http";

/**
 * MeteoSwiss open data client for the snow run (GitHub Actions only, never the app): the station
 * lists and inventories, and one data file per station a waypoint could use. The files are Latin-1.
 */

const USER_AGENT = "Gipfelfenster snow pipeline (+https://github.com/weiligao/gipfelfenster)";

type Network = (typeof METEOSWISS_NETWORKS)[number];

export interface MeteoSwissStationClient {
  stationList(network: Network): Promise<string>;
  inventory(network: Network): Promise<string>;
  /** A station's data file; null when MeteoSwiss lists the station but serves no file for it. */
  stationData(network: Network, code: string): Promise<string | null>;
}

const latin1 = new TextDecoder("latin1");

export function createMeteoSwissStationClient(options: Omit<GetOptions, "userAgent"> = {}): MeteoSwissStationClient {
  const get = async (url: string) => {
    const response = await getWithRetry(url, { ...options, userAgent: USER_AGENT });
    return response && latin1.decode(await response.arrayBuffer());
  };
  const required = async (url: string) => {
    const text = await get(url);
    if (text === null) {
      throw new Error(`MeteoSwiss has no ${url}`);
    }
    return text;
  };
  return {
    stationList: (network) => required(stationListUrl(network)),
    inventory: (network) => required(inventoryUrl(network)),
    stationData: (network, code) => get(stationDataUrl(network, code)),
  };
}

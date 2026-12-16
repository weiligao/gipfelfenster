import { describe, expect, it, vi } from "vitest";
import { createMeteoSwissStationClient } from "./stations";

/** "Gütsch" in Latin-1, as MeteoSwiss serves its files. */
const LATIN1 = new Uint8Array([0x47, 0xfc, 0x74, 0x73, 0x63, 0x68]);

describe("createMeteoSwissStationClient", () => {
  it("reads the station list as Latin-1", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(new Response(LATIN1)));
    const client = createMeteoSwissStationClient({ fetch: fetchFn });
    await expect(client.stationList("meteoswiss-automatic")).resolves.toBe("Gütsch");
    expect(fetchFn.mock.calls[0]?.[0]).toBe(
      "https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv",
    );
  });

  it("asks for a station's data file, and answers null when MeteoSwiss has none", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(new Response("", { status: 404 })));
    const client = createMeteoSwissStationClient({ fetch: fetchFn });
    await expect(client.stationData("meteoswiss-manual", "ANT")).resolves.toBeNull();
    expect(fetchFn.mock.calls[0]?.[0]).toBe(
      "https://data.geo.admin.ch/ch.meteoschweiz.ogd-nime/ant/ogd-nime_ant_d_recent.csv",
    );
  });

  it("fails without the inventory", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(new Response("", { status: 404 })));
    const client = createMeteoSwissStationClient({ fetch: fetchFn });
    await expect(client.inventory("meteoswiss-manual")).rejects.toThrow("MeteoSwiss has no");
  });
});

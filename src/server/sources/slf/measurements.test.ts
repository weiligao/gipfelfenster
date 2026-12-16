import { describe, expect, it, vi } from "vitest";
import { createSlfMeasurementClient } from "./measurements";

describe("createSlfMeasurementClient", () => {
  it("asks the public endpoints of each network", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(Response.json([{ code: "GOS2" }])));
    const client = createSlfMeasurementClient({ fetch: fetchFn });
    await expect(client.stations("slf-imis")).resolves.toEqual([{ code: "GOS2" }]);
    await client.measurements("slf-manual");
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([
      "https://measurement-api.slf.ch/public/api/imis/stations",
      "https://measurement-api.slf.ch/public/api/study-plot/measurements",
    ]);
  });

  it("fails when an endpoint is gone", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(new Response("", { status: 404 })));
    await expect(createSlfMeasurementClient({ fetch: fetchFn }).stations("slf-imis")).rejects.toThrow("SLF has no");
  });
});

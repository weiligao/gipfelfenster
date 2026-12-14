import { describe, expect, it, vi } from "vitest";
import { createForecastPageCheck } from "./forecast-page";

const noSleep = () => Promise.resolve();
const answering = (response: Response | Error) =>
  vi.fn<typeof fetch>(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)));

describe("createForecastPageCheck", () => {
  it("asks MeteoSwiss for the page with a HEAD request", async () => {
    const fetchFn = answering(new Response(null, { status: 200 }));
    const check = createForecastPageCheck({ fetch: fetchFn, sleep: noSleep });
    expect(await check("andermatt/6490")).toBe(true);
    expect(fetchFn).toHaveBeenCalledWith(
      "https://www.meteoschweiz.admin.ch/lokalprognose/andermatt/6490.html",
      expect.objectContaining({ method: "HEAD" }),
    );
  });

  it("says no only when MeteoSwiss answers 404", async () => {
    const check = (response: Response | Error) =>
      createForecastPageCheck({ fetch: answering(response), sleep: noSleep })("sils-segl-maria/7514");
    expect(await check(new Response(null, { status: 404 }))).toBe(false);
    expect(await check(new Response(null, { status: 503 }))).toBeNull();
    expect(await check(new Error("timeout"))).toBeNull();
  });
});

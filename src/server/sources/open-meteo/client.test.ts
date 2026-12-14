import { describe, expect, it, vi } from "vitest";
import fixture from "@/lib/sources/open-meteo/fixtures/forecast-2-points.json";
import { createOpenMeteoClient } from "./client";

const POINTS = [
  { lat: 46.63, lon: 8.68, elevationM: 2950 },
  { lat: 46.52, lon: 7.49, elevationM: 1650 },
];

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("createOpenMeteoClient", () => {
  it("asks for MeteoSwiss's models at each point's elevation, in Swiss time", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(json(fixture)));
    const sleep = vi.fn((_ms: number) => Promise.resolve());
    const [summit] = await createOpenMeteoClient({ fetch: fetchFn, sleep }).forecast(POINTS);
    expect(summit?.time[0]).toBe("2026-12-12T00:00");
    const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      latitude: "46.63,46.52",
      longitude: "8.68,7.49",
      elevation: "2950,1650",
      models: "meteoswiss_icon_seamless",
      timezone: "Europe/Zurich",
      past_days: "2",
    });
    expect(sleep).toHaveBeenCalledWith(6000);
  });

  it("leaves the elevation to Open-Meteo for points without one", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(json((fixture as unknown[])[0])));
    await createOpenMeteoClient({ fetch: fetchFn, sleep: () => Promise.resolve() }).forecast([
      { lat: 46.63, lon: 8.68, elevationM: null },
    ]);
    expect(new URL(String(fetchFn.mock.calls[0]?.[0])).searchParams.has("elevation")).toBe(false);
  });

  it("waits as long as a 429 asks and tries again", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ error: true, reason: "Too many requests" }, 429, { "retry-after": "90" }))
      .mockResolvedValueOnce(json(fixture));
    const sleep = vi.fn((_ms: number) => Promise.resolve());
    await createOpenMeteoClient({ fetch: fetchFn, sleep }).forecast(POINTS);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([6000, 90_000]);
  });

  it("fails on a bad request without retrying, and after five server errors", async () => {
    const bad = vi.fn<typeof fetch>(() => Promise.resolve(json({ error: true, reason: "Bad" }, 400)));
    const client = (fetchFn: typeof fetch) => createOpenMeteoClient({ fetch: fetchFn, sleep: () => Promise.resolve() });
    await expect(client(bad).forecast(POINTS)).rejects.toThrow("Open-Meteo: 400");
    expect(bad).toHaveBeenCalledTimes(1);
    const down = vi.fn<typeof fetch>(() => Promise.resolve(json({}, 503)));
    await expect(client(down).forecast(POINTS)).rejects.toThrow("503 after 5 attempts");
  });

  it("waits for the window to reset when less than a request is left of it", async () => {
    const now = 1_800_000_000_000;
    const fetchFn = vi
      .fn<typeof fetch>()
      // Other projects on the runner's address used up most of the minute.
      .mockResolvedValueOnce(
        json(fixture, 200, { "x-ratelimit-remaining": "12", "x-ratelimit-reset": String(now / 1000 + 30) }),
      )
      .mockResolvedValueOnce(
        json(fixture, 200, { "x-ratelimit-remaining": "550", "x-ratelimit-reset": String(now / 1000 + 60) }),
      )
      .mockResolvedValueOnce(json(fixture));
    const sleep = vi.fn((_ms: number) => Promise.resolve());
    const client = createOpenMeteoClient({ fetch: fetchFn, sleep, now: () => now });
    await client.forecast(POINTS);
    await client.forecast(POINTS);
    await client.forecast(POINTS);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([6000, 31_000, 6000]);
  });

  it("waits at most 10 minutes for a reset, and says so", async () => {
    const now = 1_800_000_000_000;
    const fetchFn = vi
      .fn<typeof fetch>()
      // An hourly window reported as the one that's almost used up.
      .mockResolvedValueOnce(
        json(fixture, 200, { "x-ratelimit-remaining": "3", "x-ratelimit-reset": String(now / 1000 + 3000) }),
      )
      .mockResolvedValueOnce(json(fixture));
    const sleep = vi.fn((_ms: number) => Promise.resolve());
    const log = vi.fn();
    const client = createOpenMeteoClient({ fetch: fetchFn, sleep, now: () => now, log });
    await client.forecast(POINTS);
    await client.forecast(POINTS);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([6000, 600_000]);
    expect(log).toHaveBeenCalledWith("Open-Meteo: rate limit almost used up; waiting 600 s for its reset");
  });

  it("logs the network error's cause when no answer comes", async () => {
    const cause = Object.assign(new Error("other side closed"), { code: "UND_ERR_SOCKET" });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("fetch failed", { cause }))
      .mockResolvedValueOnce(json(fixture));
    const log = vi.fn();
    await createOpenMeteoClient({ fetch: fetchFn, sleep: () => Promise.resolve(), now: () => 0, log }).forecast(POINTS);
    expect(log).toHaveBeenCalledWith(
      "Open-Meteo: TypeError: fetch failed (UND_ERR_SOCKET other side closed) after 0 s; no answer 1 of 10 times, trying again in 10 s",
    );
  });

  it("tries a request without answer again after 10 s, up to 10 times", async () => {
    const cause = Object.assign(new Error("Connect Timeout Error"), { code: "UND_ERR_CONNECT_TIMEOUT" });
    const sleep = vi.fn((_ms: number) => Promise.resolve());
    const recovers = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("fetch failed", { cause }))
      .mockRejectedValueOnce(new TypeError("fetch failed", { cause }))
      .mockResolvedValueOnce(json(fixture));
    await createOpenMeteoClient({ fetch: recovers, sleep, delayMs: 0 }).forecast(POINTS);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([0, 10_000, 10_000]);
    const gone = vi.fn<typeof fetch>(() => Promise.reject(new TypeError("fetch failed", { cause })));
    await expect(createOpenMeteoClient({ fetch: gone, sleep }).forecast(POINTS)).rejects.toThrow(
      "no answer in 10 attempts",
    );
    expect(gone).toHaveBeenCalledTimes(10);
  });

  it("logs each refusal with Open-Meteo's reason", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ error: true, reason: "Minutely API request limit exceeded" }, 429))
      .mockResolvedValueOnce(json(fixture));
    const log = vi.fn();
    await createOpenMeteoClient({ fetch: fetchFn, sleep: () => Promise.resolve(), log }).forecast(POINTS);
    expect(log).toHaveBeenCalledWith(
      "Open-Meteo: 429 (Minutely API request limit exceeded); attempt 1 of 5, trying again in 60 s",
    );
  });

  it("stops at once when the daily limit is used up", async () => {
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(json({ error: true, reason: "Daily API request limit exceeded" }, 429)),
    );
    await expect(
      createOpenMeteoClient({ fetch: fetchFn, sleep: () => Promise.resolve() }).forecast(POINTS),
    ).rejects.toThrow("Open-Meteo: 429 Daily API request limit exceeded");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("refuses an answer with the wrong number of points", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(json(fixture)));
    await expect(
      createOpenMeteoClient({ fetch: fetchFn, sleep: () => Promise.resolve() }).forecast(POINTS.slice(0, 1)),
    ).rejects.toThrow("answered 2 points for 1");
  });
});

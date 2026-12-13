import { describe, expect, it, vi } from "vitest";
import { createCamptocampClient } from "./camptocamp-client";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function client(responses: (Response | Error)[]) {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    const next = responses.shift();
    if (!next) {
      throw new Error("no more responses");
    }
    if (next instanceof Error) {
      throw next;
    }
    return next;
  });
  const sleep = vi.fn(async (_ms: number) => {});
  return { fetch: fetchMock, sleep, api: createCamptocampClient({ fetch: fetchMock, sleep, delayMs: 1000 }) };
}

describe("createCamptocampClient", () => {
  it("pages through the Swiss route list of an activity", async () => {
    const page = (ids: number[]) =>
      json({ total: 150, documents: ids.map((id) => ({ document_id: id, version: id + 1 })) });
    const { fetch, api } = client([page([1, 2]), page([3])]);
    expect(await api.listRoutes("snowshoeing")).toEqual(
      new Map([
        [1, 2],
        [2, 3],
        [3, 4],
      ]),
    );
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://api.camptocamp.org/routes?a=14067&act=snowshoeing&limit=100&offset=0",
      "https://api.camptocamp.org/routes?a=14067&act=snowshoeing&limit=100&offset=100",
    ]);
  });

  it("stops at an empty page", async () => {
    const { api } = client([json({ total: 500, documents: [] })]);
    expect(await api.listRoutes("skitouring")).toEqual(new Map());
  });

  it("fetches a route in German and returns null when it is gone", async () => {
    const { fetch, api } = client([json({ document_id: 7 }), json({}, 404)]);
    expect(await api.getRoute(7)).toEqual({ document_id: 7 });
    expect(await api.getRoute(8)).toBeNull();
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.camptocamp.org/routes/7?cook=de");
  });

  it("retries timeouts, 429 and 5xx with a longer pause each time", async () => {
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    const { sleep, api } = client([timeout, json({}, 503), json({ document_id: 7 })]);
    expect(await api.getRoute(7)).toEqual({ document_id: 7 });
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000, 3000]);
  });

  it("gives up after three attempts", async () => {
    const { api } = client([json({}, 429), json({}, 500), json({}, 502)]);
    await expect(api.getRoute(7)).rejects.toThrow("GET /routes/7?cook=de: 502 after 3 attempts");
  });

  it("doesn't retry other client errors", async () => {
    const { fetch, api } = client([json({}, 400)]);
    await expect(api.getRoute(7)).rejects.toThrow("GET /routes/7?cook=de: 400");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("fails on a list page of the wrong shape", async () => {
    const { api } = client([json({ documents: "nope" })]);
    await expect(api.listRoutes("skitouring")).rejects.toThrow();
  });
});

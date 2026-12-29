import { describe, expect, it, vi } from "vitest";
import { createCamptocampClient, parseRetryAfter } from "./client";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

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

  it("returns an empty list when there are no routes", async () => {
    const { api } = client([json({ total: 0, documents: [] })]);
    expect(await api.listRoutes("skitouring")).toEqual(new Map());
  });

  it("fails when the list ends before its total", async () => {
    const { api } = client([json({ total: 500, documents: [] })]);
    await expect(api.listRoutes("skitouring")).rejects.toThrow("Route list for skitouring ended at 0 of 500");
  });

  it("pages through the Swiss outings of an activity in a date range", async () => {
    const page = (ids: number[]) => json({ total: 101, documents: ids.map((id) => ({ document_id: id })) });
    const { fetch, api } = client([page([5, 6]), page([7])]);
    expect(await api.listOutings("skitouring", "2026-12-02", "2026-12-16")).toEqual([5, 6, 7]);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://api.camptocamp.org/outings?a=14067&act=skitouring&date=2026-12-02,2026-12-16&limit=100&offset=0",
      "https://api.camptocamp.org/outings?a=14067&act=skitouring&date=2026-12-02,2026-12-16&limit=100&offset=100",
    ]);
  });

  it("lists every outing of a route, page by page", async () => {
    const page = (id: number) => json({ total: 150, documents: [{ document_id: id }] });
    const { fetch, api } = client([page(1), page(2)]);
    expect(await api.listRouteOutings(7)).toEqual([{ document_id: 1 }, { document_id: 2 }]);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://api.camptocamp.org/outings?r=7&limit=100&offset=0",
      "https://api.camptocamp.org/outings?r=7&limit=100&offset=100",
    ]);
  });

  it("fetches an outing", async () => {
    const { fetch, api } = client([json({ document_id: 9 })]);
    expect(await api.getOuting(9)).toEqual({ document_id: 9 });
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.camptocamp.org/outings/9");
  });

  it("fetches a route in German and returns null when it is gone", async () => {
    const { fetch, api } = client([json({ document_id: 7 }), json({}, 404)]);
    expect(await api.getRoute(7)).toEqual({ document_id: 7 });
    expect(await api.getRoute(8)).toBeNull();
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.camptocamp.org/routes/7?cook=de");
  });

  it("fetches a route's texts in every language", async () => {
    const { fetch, api } = client([json({ document_id: 7 })]);
    expect(await api.getRouteTexts(7)).toEqual({ document_id: 7 });
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.camptocamp.org/routes/7");
  });

  it("retries timeouts, 429 and 5xx after 30 s and then 2 min", async () => {
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    const { sleep, api } = client([timeout, json({}, 503), json({ document_id: 7 })]);
    expect(await api.getRoute(7)).toEqual({ document_id: 7 });
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 30_000, 120_000]);
  });

  it("waits as long as Retry-After asks, up to ten minutes", async () => {
    const { sleep, api } = client([
      json({}, 429, { "retry-after": "90" }),
      json({}, 429, { "retry-after": "86400" }),
      json({ document_id: 7 }),
    ]);
    expect(await api.getRoute(7)).toEqual({ document_id: 7 });
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 90_000, 600_000]);
  });

  it("says who is asking", async () => {
    const { fetch, api } = client([json({ document_id: 7 })]);
    await api.getRoute(7);
    const headers = new Headers(fetch.mock.calls[0]?.[1]?.headers);
    expect(headers.get("user-agent")).toMatch(/^Gipfelfenster .*github\.com\/weiligao\/gipfelfenster/);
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

describe("parseRetryAfter", () => {
  const now = Date.parse("2026-12-14T03:00:00Z");

  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("120", now)).toBe(120_000);
    expect(parseRetryAfter("Mon, 14 Dec 2026 03:01:00 GMT", now)).toBe(60_000);
    expect(parseRetryAfter("Mon, 14 Dec 2026 02:00:00 GMT", now)).toBe(0);
  });

  it("is null when the header is missing or unreadable", () => {
    expect(parseRetryAfter(null, now)).toBeNull();
    expect(parseRetryAfter("", now)).toBeNull();
    expect(parseRetryAfter("soon", now)).toBeNull();
  });
});

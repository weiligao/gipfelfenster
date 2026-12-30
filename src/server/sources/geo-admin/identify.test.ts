import { describe, expect, it, vi } from "vitest";
import { allFeatures, findFeatures } from "./identify";

const page = (count: number) => Response.json({ results: Array.from({ length: count }, (_, i) => ({ id: i })) });

describe("allFeatures", () => {
  it("asks for the next page until one isn't full", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page(200)).mockResolvedValueOnce(page(26));
    expect(await allFeatures("ch.layer", { fetch, userAgent: "test" })).toHaveLength(226);
    const asked = fetch.mock.calls.map(([url]) => new URL(String(url)).searchParams);
    expect(asked.map((query) => query.get("offset"))).toEqual(["0", "200"]);
    expect(asked[0]?.get("layers")).toBe("all:ch.layer");
  });

  it("skips nothing of a layer with two kinds of features, whose pages have up to twice as many", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page(202)).mockResolvedValueOnce(page(26));
    expect(await allFeatures("ch.layer", { fetch, userAgent: "test" })).toHaveLength(228);
    const asked = fetch.mock.calls.map(([url]) => new URL(String(url)).searchParams.get("offset"));
    expect(asked).toEqual(["0", "200"]);
  });

  it("fails when the API does", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 500 }));
    await expect(allFeatures("ch.layer", { fetch, sleep: async () => {}, userAgent: "test" })).rejects.toThrow("500");
  });
});

it("finds the features with a value, with their lines", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page(3));
  const search = { field: "objektart", value: "22" };
  expect(await findFeatures("ch.layer", search, { fetch, userAgent: "test" })).toHaveLength(3);
  const query = new URL(String(fetch.mock.calls[0]?.[0])).searchParams;
  expect(Object.fromEntries(query)).toMatchObject({
    layer: "ch.layer",
    searchField: "objektart",
    searchText: "22",
    contains: "false",
    returnGeometry: "true",
  });
});

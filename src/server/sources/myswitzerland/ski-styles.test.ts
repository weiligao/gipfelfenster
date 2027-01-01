import { describe, expect, it, vi } from "vitest";
import fixture from "@/lib/sources/myswitzerland/fixtures/cross-country-trails.json";
import { fetchSkiStyles } from "./ski-styles";

const page = (from: number, to: number) =>
  Response.json({ meta: { page: { totalPages: 2 } }, data: fixture.data.slice(from, to) });

describe("fetchSkiStyles", () => {
  it("reads every page with the key", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page(0, 2)).mockResolvedValueOnce(page(2, 3));
    const styles = await fetchSkiStyles("secret", { fetch });
    expect([...styles.keys()].sort()).toEqual(["435", "436", "471"]);
    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).searchParams.get("page"))).toEqual(["0", "1"]);
    expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ "x-api-key": "secret" });
  });

  it("fails when the API does", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 403 }));
    await expect(fetchSkiStyles("wrong", { fetch, sleep: async () => {} })).rejects.toThrow("403");
  });
});

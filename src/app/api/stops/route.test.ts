import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findStations } from "@/server/search";
import { GET } from "./route";

vi.mock("@/server/search", () => ({ findStations: vi.fn() }));

beforeEach(() => {
  vi.mocked(findStations).mockReset();
  vi.mocked(findStations).mockResolvedValue([{ id: "8509000", name: "Chur" }]);
});

describe("GET /api/stops", () => {
  it("answers the stops matching the query, cached for a day", async () => {
    const response = await GET(new NextRequest("https://example.test/api/stops?q=chu"));
    expect(await response.json()).toEqual([{ id: "8509000", name: "Chur" }]);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400");
    expect(vi.mocked(findStations).mock.calls[0]?.[0]).toBe("chu");
  });

  it("cuts a long query short", async () => {
    await GET(new NextRequest(`https://example.test/api/stops?q=${"a".repeat(500)}`));
    expect(vi.mocked(findStations).mock.calls[0]?.[0]).toHaveLength(60);
  });
});

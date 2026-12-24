import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadTourGeometry } from "@/server/tours/geometry";
import { GET } from "./route";

vi.mock("@/server/db/client", () => ({ appDb: () => ({}) }));
vi.mock("@/server/tours/geometry", () => ({ loadTourGeometry: vi.fn() }));

const get = (id: string) =>
  GET(new NextRequest(`https://example.test/api/tours/${id}/geometry`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.mocked(loadTourGeometry).mockReset();
});

describe("GET /api/tours/<id>/geometry", () => {
  it("answers a tour's geometry, kept by the CDN for a day", async () => {
    const geometry = {
      value: { line: [[8.5, 46.6] as [number, number], [8.6, 46.7] as [number, number]], waypoints: [] },
      source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/1/de" },
      license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
      asOf: "2026-12-14T03:00:00.000Z",
      method: "stated" as const,
    };
    vi.mocked(loadTourGeometry).mockResolvedValue(geometry);
    const response = await get("12");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");
    expect(await response.json()).toEqual(geometry);
    expect(loadTourGeometry).toHaveBeenCalledWith({}, 12);
  });

  it("answers 404 for an unknown tour, not cached", async () => {
    vi.mocked(loadTourGeometry).mockResolvedValue(null);
    const response = await get("12");
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers 404 for anything but an ID, without asking the database", async () => {
    for (const id of ["abc", "-1", "1.5", "99999999999"]) {
      expect((await get(id)).status).toBe(404);
    }
    expect(loadTourGeometry).not.toHaveBeenCalled();
  });
});

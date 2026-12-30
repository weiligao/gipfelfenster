import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TourResults } from "@/lib/tours/summary";
import { searchDay } from "@/server/search";
import { visitorMarks } from "@/server/favorites";
import { GET } from "./route";

vi.mock("@/server/search", () => ({ searchDay: vi.fn() }));
vi.mock("@/server/favorites", () => ({ visitorMarks: vi.fn() }));

const RESULTS: TourResults = { total: 45, available: 120, page: 2, pages: 3, hidden: [], tours: [] };
const MARKS = { isSignedIn: true, favorites: new Set([7]), hidden: new Set([8]) };

beforeEach(() => {
  vi.mocked(searchDay).mockReset();
  vi.mocked(visitorMarks).mockResolvedValue(MARKS);
  vi.mocked(searchDay).mockResolvedValue({
    results: RESULTS,
    origin: { id: "8503000", name: "Zürich HB" },
    date: "2026-12-15",
    travelDates: null,
    withTravel: false,
    withWeather: false,
    forecast: null,
    bulletin: null,
  });
});

describe("GET /api/tours", () => {
  it("answers one page of the same search as the home page, not cached in shared caches", async () => {
    const response = await GET(
      new NextRequest("https://example.test/api/tours?activity=snowshoe-tour&grade-max=2&from=8509000&page=2"),
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual(RESULTS);
    // The station too, so more tours come from the same station as the page's.
    expect(vi.mocked(searchDay).mock.calls[0]?.[0]).toMatchObject({
      activity: "snowshoeing",
      grade: { min: null, max: 2 },
      from: "8509000",
      page: 2,
    });
    // Like the page, so a search by name goes on with the tours the filters leave out, the favorites come first and the hidden tours are left out.
    expect(vi.mocked(searchDay).mock.calls[0]?.[3]).toEqual({ withLeftOut: true, ...MARKS });
  });

  it("answers without the marks when they can't be read", async () => {
    vi.mocked(visitorMarks).mockResolvedValue(null);
    expect((await GET(new NextRequest("https://example.test/api/tours"))).status).toBe(200);
    expect(vi.mocked(searchDay).mock.calls[0]?.[3]).toEqual({ withLeftOut: true });
  });

  it("ignores parameters that don't parse, like the page does", async () => {
    await GET(new NextRequest("https://example.test/api/tours?page=-3&activity=paragliding&date=2027-07-01"));
    expect(vi.mocked(searchDay).mock.calls[0]?.[0]).toMatchObject({ activity: "hiking", page: 1 });
  });
});

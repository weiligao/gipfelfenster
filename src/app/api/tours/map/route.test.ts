import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import type { TourMarker } from "@/lib/tours/summary";
import { searchMarkers } from "@/server/search";
import { GET } from "./route";

vi.mock("@/server/search", () => ({ searchMarkers: vi.fn() }));

const MARKER: TourMarker = {
  id: 1,
  title: "Testtour",
  position: { lon: 7.5, lat: 46.5 },
  weather: "good",
  conditions: null,
  fits: true,
};

it("answers the markers of the page's search, not cached in shared caches", async () => {
  vi.mocked(searchMarkers).mockResolvedValue([MARKER]);
  const response = await GET(
    new NextRequest("https://example.test/api/tours/map?activity=hike&grade-min=2&grade-max=3"),
  );
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ tours: [MARKER] });
  expect(vi.mocked(searchMarkers).mock.calls[0]?.[0]).toMatchObject({
    activity: "hiking",
    grade: { min: 2, max: 3 },
  });
});

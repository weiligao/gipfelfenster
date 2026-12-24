import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import type { TourSummary } from "@/lib/tours/summary";
import { searchTour } from "@/server/search";
import { GET } from "./route";

vi.mock("@/server/search", () => ({ searchTour: vi.fn() }));

const get = (path: string, id: string) =>
  GET(new NextRequest(`https://example.test${path}`), { params: Promise.resolve({ id }) });

it("answers one tour of the page's search, not cached in shared caches", async () => {
  vi.mocked(searchTour).mockResolvedValue({ id: 7, title: "Testtour" } as TourSummary);
  const response = await get("/api/tours/7?activity=hike&from=8509000", "7");
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ id: 7, title: "Testtour" });
  expect(vi.mocked(searchTour).mock.calls[0]?.slice(0, 2)).toMatchObject([7, { activity: "hiking", from: "8509000" }]);
});

it("answers 404 when the search doesn't find the tour", async () => {
  vi.mocked(searchTour).mockResolvedValue(null);
  expect((await get("/api/tours/abc", "abc")).status).toBe(404);
});

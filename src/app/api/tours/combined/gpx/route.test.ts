import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { Use } from "@/lib/tours/combined";
import { combinedUses } from "@/server/search";
import { loadTourTrack } from "@/server/tours/geometry";
import { GET } from "./route";

vi.mock("@/server/db/client", () => ({ appDb: () => ({}) }));
vi.mock("@/server/search", () => ({ combinedUses: vi.fn() }));
vi.mock("@/server/tours/geometry", () => ({ loadTourTrack: vi.fn() }));

const get = (query: string) => GET(new NextRequest(`https://example.test/api/tours/combined/gpx${query}`));
const place = (name: string, lat: number) => ({ name, kind: null, position: { lon: 8, lat }, elevationM: null });
const use = (from: number, to: number): Use => ({
  way: "reverse",
  from: place("A", from),
  to: place("B", to),
  start: null,
  end: null,
  ascentM: null,
  descentM: null,
});

beforeEach(() => {
  vi.mocked(combinedUses).mockReset();
  vi.mocked(loadTourTrack).mockReset();
});

it("answers one file with the stages as they are done, without one that has no line", async () => {
  vi.mocked(combinedUses).mockResolvedValue([
    { id: 12, use: use(46.7, 46.6) },
    { id: 34, use: use(46.6, 46.5) },
  ]);
  vi.mocked(loadTourTrack).mockResolvedValueOnce({
    title: "Höhenweg",
    source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/1/de" },
    license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
    line: [
      [8, 46.6],
      [8, 46.7],
    ],
    waypoints: [],
  });
  vi.mocked(loadTourTrack).mockResolvedValueOnce(null);
  const response = await get("?stages=12_34");
  expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="deine-tour.gpx"');
  expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");
  const gpx = await response.text();
  expect(gpx.match(/<trk>/g)).toHaveLength(1);
  expect(gpx.match(/lat="[^"]+"/g)).toEqual(['lat="46.7"', 'lat="46.6"']);
  expect(combinedUses).toHaveBeenCalledWith([
    { id: 12, night: false },
    { id: 34, night: true },
  ]);
});

it("answers 404 without a route or for anything but stages, not cached", async () => {
  vi.mocked(combinedUses).mockResolvedValue([]);
  const response = await get("?stages=12");
  expect(response.status).toBe(404);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  for (const wrong of ["", "?stages=abc", "?stages=1-2-3-4-5-6-7-8-9-10-11"]) {
    expect((await get(wrong)).status).toBe(404);
  }
  expect(combinedUses).toHaveBeenCalledTimes(1);
});

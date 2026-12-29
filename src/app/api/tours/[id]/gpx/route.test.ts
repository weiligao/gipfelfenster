import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { loadTourTrack } from "@/server/tours/geometry";
import { GET } from "./route";

vi.mock("@/server/db/client", () => ({ appDb: () => ({}) }));
vi.mock("@/server/tours/geometry", () => ({ loadTourTrack: vi.fn() }));

const get = (id: string, query = "") =>
  GET(new NextRequest(`https://example.test/api/tours/${id}/gpx${query}`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.mocked(loadTourTrack).mockReset();
});

it("answers a file named after the tour, kept by the CDN for a day", async () => {
  vi.mocked(loadTourTrack).mockResolvedValue({
    title: "Pazolastock: Überschreitung",
    source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/1/de" },
    license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
    line: [
      [8.5, 46.6],
      [8.6, 46.7],
    ],
    waypoints: [],
  });
  const response = await get("12");
  expect(response.headers.get("Content-Type")).toBe("application/gpx+xml; charset=utf-8");
  expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="pazolastock-uberschreitung.gpx"');
  expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");
  expect(await response.text()).toContain('<trkpt lat="46.6" lon="8.5">');
  expect(loadTourTrack).toHaveBeenCalledWith({}, 12, "de");
  await get("12", "?lang=fr");
  expect(loadTourTrack).toHaveBeenLastCalledWith({}, 12, "fr");
});

it("answers 404 for a tour without a route and for anything but an ID, not cached", async () => {
  vi.mocked(loadTourTrack).mockResolvedValue(null);
  const response = await get("12");
  expect(response.status).toBe(404);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect((await get("abc")).status).toBe(404);
  expect(loadTourTrack).toHaveBeenCalledTimes(1);
});

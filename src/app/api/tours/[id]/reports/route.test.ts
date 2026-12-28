import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadTourReports } from "@/server/reports/store";
import { GET } from "./route";

vi.mock("@/server/db/client", () => ({ appDb: () => ({}) }));
vi.mock("@/server/reports/store", () => ({ loadTourReports: vi.fn() }));

const get = (id: string) =>
  GET(new NextRequest(`https://example.test/api/tours/${id}/reports`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.mocked(loadTourReports).mockReset();
  vi.useFakeTimers({ now: new Date("2026-12-16T23:30:00Z") });
  return () => vi.useRealTimers();
});

describe("GET /api/tours/<id>/reports", () => {
  it("answers a tour's reports as of today in Switzerland, kept by the CDN for an hour", async () => {
    vi.mocked(loadTourReports).mockResolvedValue([]);
    const response = await get("12");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=3600");
    expect(await response.json()).toEqual([]);
    expect(loadTourReports).toHaveBeenCalledWith({}, 12, "2026-12-17");
  });

  it("answers 404 for anything but an ID, without asking the database", async () => {
    for (const id of ["abc", "-1", "1.5", "99999999999"]) {
      expect((await get(id)).status).toBe(404);
    }
    expect(loadTourReports).not.toHaveBeenCalled();
  });
});

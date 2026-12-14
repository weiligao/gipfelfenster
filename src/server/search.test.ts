import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogueTour } from "@/lib/catalogue/tour-filter";
import { parseTourSearch } from "@/lib/tour-search";
import { catalogueVersion, loadTours } from "@/server/catalogue/tours";
import { loadTravelDay, travelMeta } from "@/server/travel/store";
import { searchDay } from "./search";

// Next's data cache is tested by Next; here every call goes straight to the database.
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn }));
vi.mock("@/server/db/client", () => ({ appDb: () => ({}) }));
vi.mock("@/server/catalogue/tours", () => ({ catalogueVersion: vi.fn(), loadTours: vi.fn() }));
vi.mock("@/server/travel/store", () => ({ travelMeta: vi.fn(), loadTravelDay: vi.fn() }));

const ORIGIN = { id: "8503000", name: "Zürich HB" };

const TOUR: CatalogueTour = {
  id: 1,
  activity: "skitouring",
  title: "Testtour",
  url: "https://www.camptocamp.org/routes/1/de",
  routeType: "round-trip",
  grade: null,
  ascentM: 1000,
  descentM: 1000,
  highestPointM: 2500,
  durationMin: 300,
  ascentShare: 0.7,
  fetchedAt: "2026-12-14T03:00:00.000Z",
  accessPoints: [{ stops: [{ id: "8501001", name: "Gruebe", distanceM: 200 }] }],
  stopsAsOf: "2026-12-14T03:00:00.000Z",
};

const META = { version: 3, computedAt: "2026-12-14T02:00:00.000Z", firstDate: "2026-12-14", lastDate: "2026-12-27" };

beforeEach(() => {
  vi.mocked(catalogueVersion).mockResolvedValue("2026-12-14T03:00:00.000Z");
  vi.mocked(loadTours).mockResolvedValue([TOUR]);
  vi.mocked(travelMeta).mockResolvedValue(META);
  vi.mocked(loadTravelDay).mockReset();
  vi.mocked(loadTravelDay).mockResolvedValue({
    out: [["8501001", [{ departure: 390, arrival: 540 }]]],
    back: [["8501001", [{ departure: 1020, arrival: 1170 }]]],
  });
});

describe("searchDay", () => {
  it("searches tomorrow by default, with that day's travel times", async () => {
    const day = await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    expect(day.date).toBe("2026-12-15");
    expect(day.withTravel).toBe(true);
    expect(day.travelDates).toEqual({ firstDate: "2026-12-14", lastDate: "2026-12-27" });
    expect(loadTravelDay).toHaveBeenCalledWith({}, 3, "8503000", "2026-12-15");
    expect(day.results.tours[0]?.day?.home?.journey.arrival).toBe(1170);
  });

  it("lists the tours without travel for a date the nightly run doesn't cover", async () => {
    const day = await searchDay(parseTourSearch({ date: "2027-02-01" }), ORIGIN, "2026-12-14");
    expect(day.withTravel).toBe(false);
    expect(loadTravelDay).not.toHaveBeenCalled();
    expect(day.results.tours.map((tour) => tour.day)).toEqual([null]);
  });

  it("works before the first nightly run", async () => {
    vi.mocked(travelMeta).mockResolvedValue(null);
    const day = await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    expect(day.withTravel).toBe(false);
    expect(day.travelDates).toBeNull();
  });
});

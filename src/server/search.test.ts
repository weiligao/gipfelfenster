import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogueTour } from "@/lib/catalogue/tour-filter";
import { PACK_FORMAT } from "@/lib/catalogue/tour-pack";
import { parseTourSearch } from "@/lib/tour-search";
import { encodeTravelRow } from "@/lib/travel/rows";
import { catalogueVersion, loadTours } from "@/server/catalogue/tours";
import { loadTravelDay, travelMeta } from "@/server/travel/store";
import type { searchDay as SearchDayFn } from "./search";

type SearchDay = typeof SearchDayFn;

// Next's data cache is tested by Next; here every call goes straight to the database.
const cacheKeys = vi.hoisted((): (string[] | undefined)[] => []);
vi.mock("next/cache", () => ({
  unstable_cache: <T>(fn: T, keyParts?: string[]) => {
    cacheKeys.push(keyParts);
    return fn;
  },
}));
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
  fetchedAt: "2026-12-14T03:00:00.000Z",
  accessPoints: [{ stops: [{ id: "8501001", name: "Gruebe" }] }],
};

const META = { version: 3, computedAt: "2026-12-14T02:00:00.000Z", firstDate: "2026-12-14", lastDate: "2026-12-27" };

beforeEach(() => {
  vi.mocked(catalogueVersion).mockResolvedValue("2026-12-14T03:00:00.000Z");
  vi.mocked(loadTours).mockReset();
  vi.mocked(loadTours).mockResolvedValue([TOUR]);
  vi.mocked(travelMeta).mockReset();
  vi.mocked(travelMeta).mockResolvedValue(META);
  vi.mocked(loadTravelDay).mockReset();
  const encode = (departure: number, arrival: number) =>
    Buffer.from(encodeTravelRow(new Map([["8501001", [{ departure, arrival }]]]))).toString("base64");
  vi.mocked(loadTravelDay).mockResolvedValue({ out: encode(390, 540), back: encode(1020, 1170) });
});

// Each test gets a fresh module, so nothing stays in its memory from the test before.
let searchDay: SearchDay;
beforeEach(async () => {
  vi.resetModules();
  ({ searchDay } = await import("./search"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("searchDay", () => {
  it("keys the cached tours by their form, so a deployment never reads an older one", () => {
    expect(cacheKeys).toContainEqual(["tours", String(PACK_FORMAT)]);
  });

  it("searches tomorrow by default, with that day's travel times", async () => {
    const day = await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    expect(day.date).toBe("2026-12-15");
    expect(day.withTravel).toBe(true);
    expect(day.travelDates).toEqual({ firstDate: "2026-12-14", lastDate: "2026-12-27" });
    expect(loadTravelDay).toHaveBeenCalledWith({}, 3, "8503000", "2026-12-15");
    expect(day.results.tours[0]?.travel?.minutes).toBe(300);
    expect(day.results.total).toBe(1);
  });

  it("lists the tours without travel for a date the nightly run doesn't cover", async () => {
    const day = await searchDay(parseTourSearch({ date: "2027-02-01" }), ORIGIN, "2026-12-14");
    expect(day.withTravel).toBe(false);
    expect(loadTravelDay).not.toHaveBeenCalled();
    expect(day.results.tours.map((tour) => tour.travel)).toEqual([null]);
  });

  it("works before the first nightly run", async () => {
    vi.mocked(travelMeta).mockResolvedValue(null);
    const day = await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    expect(day.withTravel).toBe(false);
    expect(day.travelDates).toBeNull();
  });

  it("answers a repeated search from memory, without loading again", async () => {
    await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    const again = await searchDay(parseTourSearch({ ascentMax: "1500" }), ORIGIN, "2026-12-14");
    expect(again.results.total).toBe(1);
    expect(loadTours).toHaveBeenCalledTimes(1);
    expect(loadTravelDay).toHaveBeenCalledTimes(1);
    expect(travelMeta).toHaveBeenCalledTimes(1);
  });

  it("loads again once a minute has passed and the versions changed", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-14T08:00:00Z") });
    await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    vi.mocked(catalogueVersion).mockResolvedValue("2026-12-21T03:00:00.000Z");
    vi.mocked(travelMeta).mockResolvedValue({ ...META, version: 4 });

    vi.advanceTimersByTime(30_000);
    await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    expect(loadTours).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(30_000);
    await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    expect(loadTours).toHaveBeenCalledTimes(2);
    expect(loadTravelDay).toHaveBeenLastCalledWith({}, 4, "8503000", "2026-12-15");
  });

  it("tries again after a failed load instead of keeping the failure", async () => {
    vi.mocked(loadTours).mockRejectedValueOnce(new Error("connection lost"));
    await expect(searchDay(parseTourSearch({}), ORIGIN, "2026-12-14")).rejects.toThrow("connection lost");
    const day = await searchDay(parseTourSearch({}), ORIGIN, "2026-12-14");
    expect(day.results.total).toBe(1);
  });
});

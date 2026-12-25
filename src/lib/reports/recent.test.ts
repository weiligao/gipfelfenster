import { describe, expect, it } from "vitest";
import { daysBefore, recentReports, type RecentReports, type StoredReport } from "./recent";

const report = (id: number, date: string): StoredReport => ({
  id,
  url: `https://www.camptocamp.org/outings/${id}`,
  date,
  rating: "good",
  snowFromM: null,
  routeIds: [1],
  activities: ["skitouring"],
});

const data = (reports: StoredReport[], tourId = 7): RecentReports => ({
  reports: Object.fromEntries(reports.map((r) => [r.id, r])),
  tours: { [tourId]: reports.map((r) => r.id) },
});

describe("daysBefore", () => {
  it("counts back across a month", () => {
    expect(daysBefore("2026-12-03", 14)).toBe("2026-11-19");
  });
});

describe("recentReports", () => {
  it("keeps reports from the last 14 days, newest first, without the matching fields", () => {
    const reports = recentReports(data([report(1, "2026-12-10"), report(2, "2026-12-15")]), [7], "2026-12-16");
    expect(reports).toEqual([
      { id: 2, url: "https://www.camptocamp.org/outings/2", date: "2026-12-15", rating: "good", snowFromM: null },
      { id: 1, url: "https://www.camptocamp.org/outings/1", date: "2026-12-10", rating: "good", snowFromM: null },
    ]);
  });

  it("drops a report 15 days old and keeps one 14 days old", () => {
    const reports = recentReports(data([report(1, "2026-12-01"), report(2, "2026-12-02")]), [7], "2026-12-16");
    expect(reports.map((r) => r.id)).toEqual([2]);
  });

  it("drops a report dated after today", () => {
    expect(recentReports(data([report(1, "2026-12-17")]), [7], "2026-12-16")).toEqual([]);
  });

  it("shows at most three, the later report first on the same day", () => {
    const reports = recentReports(
      data([report(1, "2026-12-14"), report(2, "2026-12-15"), report(3, "2026-12-15"), report(4, "2026-12-12")]),
      [7],
      "2026-12-16",
    );
    expect(reports.map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it("lists a report on two of the tour's entries once", () => {
    const both = { ...data([report(1, "2026-12-15")]), tours: { 7: [1], 8: [1] } };
    expect(recentReports(both, [7, 8], "2026-12-16").map((r) => r.id)).toEqual([1]);
  });

  it("is empty for a tour without reports", () => {
    expect(recentReports(data([report(1, "2026-12-15")]), [8], "2026-12-16")).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { daysBefore, shownReports, type RecentReports, type StoredReport } from "./recent";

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

describe("shownReports", () => {
  it("lists the reports newest first, without the matching fields", () => {
    const reports = shownReports(data([report(1, "2026-12-10"), report(2, "2026-12-15")]), [7], "2026-12-16");
    expect(reports).toEqual([
      {
        id: 2,
        url: "https://www.camptocamp.org/outings/2",
        date: "2026-12-15",
        rating: "good",
        snowFromM: null,
        recent: true,
      },
      {
        id: 1,
        url: "https://www.camptocamp.org/outings/1",
        date: "2026-12-10",
        rating: "good",
        snowFromM: null,
        recent: true,
      },
    ]);
  });

  it("counts a report 14 days old as recent, but not one 15 days old", () => {
    const reports = shownReports(data([report(1, "2026-12-01"), report(2, "2026-12-02")]), [7], "2026-12-16");
    expect(reports).toMatchObject([
      { id: 2, recent: true },
      { id: 1, recent: false },
    ]);
  });

  it("drops a report dated after today", () => {
    expect(shownReports(data([report(1, "2026-12-17")]), [7], "2026-12-16")).toEqual([]);
  });

  it("shows at most three, the later report first on the same day", () => {
    const reports = shownReports(
      data([report(1, "2026-12-14"), report(2, "2026-12-15"), report(3, "2026-12-15"), report(4, "2026-12-12")]),
      [7],
      "2026-12-16",
    );
    expect(reports?.map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it("lists a report on two of the tour's entries once", () => {
    const both = { ...data([report(1, "2026-12-15")]), tours: { 7: [1], 8: [1] } };
    expect(shownReports(both, [7, 8], "2026-12-16")?.map((r) => r.id)).toEqual([1]);
  });

  it("shows the last ones however old, also next to a recent one", () => {
    const all = data([
      report(1, "2010-02-05"),
      report(2, "2011-02-05"),
      report(3, "2019-03-02"),
      report(4, "2026-12-15"),
    ]);
    expect(shownReports(all, [7], "2026-12-16")).toMatchObject([
      { id: 4, recent: true },
      { id: 3, recent: false },
      { id: 2, recent: false },
    ]);
  });

  it("is empty for a tour without reports, and null when it isn't known whether it has one", () => {
    const none = { reports: {}, tours: { 7: [] } };
    expect(shownReports(none, [7], "2026-12-16")).toEqual([]);
    expect(shownReports(none, [8], "2026-12-16")).toBeNull();
    expect(shownReports(none, [7, 8], "2026-12-16")).toBeNull();
  });
});

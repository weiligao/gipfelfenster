import { describe, expect, it } from "vitest";
import {
  dateChoices,
  distanceBounds,
  MEASURED_ACTIVITIES,
  nextDay,
  parseTourSearch,
  swissDate,
  tourPagePath,
  tourSearchQuery,
} from "./tour-search";

const OPEN = { min: null, max: null };

describe("parseTourSearch", () => {
  it("defaults to the season's activity with no filters", () => {
    expect(parseTourSearch({}, "2026-07-01")).toEqual({
      date: null,
      from: null,
      activity: "hiking",
      text: "",
      grade: OPEN,
      barrierFree: null,
      skiStyle: null,
      ascentM: OPEN,
      descentM: OPEN,
      distanceKm: OPEN,
      withoutConnection: false,
      withReports: false,
      withClosed: false,
      travelHours: null,
      minWeather: "good",
      minConditions: "good",
      sort: "travel",
      order: "asc",
      view: "list",
      tour: null,
      page: 1,
    });
  });

  it("takes the season from the chosen date, else from tomorrow", () => {
    const activityOn = (day: string) => parseTourSearch({ date: day }, "2026-07-01").activity;
    expect(["2026-11-30", "2026-12-01", "2027-04-30", "2027-05-01"].map(activityOn)).toEqual([
      "hiking",
      "skitouring",
      "skitouring",
      "hiking",
    ]);
    expect(parseTourSearch({}, "2026-11-30").activity).toBe("skitouring");
    expect(parseTourSearch({}, "2027-04-30").activity).toBe("hiking");
    expect(parseTourSearch({ activity: "hike" }, "2026-12-15").activity).toBe("hiking");
  });

  it("reads every field", () => {
    expect(
      parseTourSearch({
        activity: "snowshoe-tour",
        q: "  Crête   du Moléson ",
        "grade-min": "1",
        "grade-max": "3",
        "ascent-min": "500",
        "ascent-max": "1200",
        "descent-min": "300",
        "distance-min": "5",
        "distance-max": "12",
        connection: "any",
        reports: "recent",
        "travel-max": "4.5",
        weather: "any",
        conditions: "fair",
        sort: "ascent",
        order: "desc",
        date: "2027-01-16",
        from: "8509000",
        page: "3",
      }),
    ).toEqual({
      date: "2027-01-16",
      from: "8509000",
      activity: "snowshoeing",
      text: "Crête du Moléson",
      grade: { min: null, max: 3 },
      barrierFree: null,
      skiStyle: null,
      ascentM: { min: 500, max: 1200 },
      descentM: { min: 300, max: null },
      distanceKm: { min: 5, max: 12 },
      withoutConnection: true,
      withReports: true,
      withClosed: false,
      travelHours: 4.5,
      minWeather: "any",
      minConditions: "fair",
      sort: "ascent",
      order: "desc",
      view: "list",
      tour: null,
      page: 3,
    });
  });

  it("reads the style for cross-country trails only, and keeps it in the URL", () => {
    const search = parseTourSearch({ activity: "cross-country-ski", style: "skating" });
    expect(search.skiStyle).toBe("skating");
    expect(tourSearchQuery(search)).toBe("?activity=cross-country-ski&style=skating");
    expect(parseTourSearch({ activity: "cross-country-ski", style: "any" }).skiStyle).toBeNull();
    expect(parseTourSearch({ activity: "hike", style: "skating" }).skiStyle).toBeNull();
  });

  it("keeps the map in the URL, and the list, the default, out of it", () => {
    const map = parseTourSearch({ activity: "hike", view: "map" });
    expect(map.view).toBe("map");
    expect(tourSearchQuery(map)).toBe("?activity=hike&view=map");
    expect(tourSearchQuery({ ...map, view: "list" })).toBe("?activity=hike");
    expect(parseTourSearch({ view: "globe" }).view).toBe("list");
  });

  it("keeps the tour chosen on the map in the URL, not in the list's", () => {
    const map = parseTourSearch({ activity: "hike", view: "map", tour: "7" });
    expect(map.tour).toBe(7);
    expect(tourSearchQuery(map)).toBe("?activity=hike&view=map&tour=7");
    expect(tourSearchQuery({ ...map, view: "list" })).toBe("?activity=hike");
    expect(parseTourSearch({ tour: "7" }).tour).toBeNull();
    expect(parseTourSearch({ view: "map", tour: "-1" }).tour).toBeNull();
  });

  it("reads a Swiss stop number as the station, and nothing else", () => {
    expect(parseTourSearch({ from: " 8500218 " }).from).toBe("8500218");
    for (const from of ["8503000", "1234567", "850021", "85002180", "ch:1:sloid:218", "Olten"]) {
      expect(parseTourSearch({ from }).from).toBeNull();
    }
  });

  it("reads the barrier-free filter for hikes only, without the grades", () => {
    const params = { "barrier-free": "only", "barrier-free-min": "2", "barrier-free-max": "2", "grade-min": "2" };
    expect(parseTourSearch({ activity: "hike", ...params })).toMatchObject({
      barrierFree: { min: 2, max: 2 },
      grade: OPEN,
    });
    expect(parseTourSearch({ activity: "hike", "barrier-free": "only" }).barrierFree).toEqual(OPEN);
    expect(parseTourSearch({ activity: "hike", "barrier-free-min": "2" }).barrierFree).toBeNull();
    expect(parseTourSearch({ activity: "ski-tour", ...params })).toMatchObject({
      barrierFree: null,
      skiStyle: null,
      grade: { min: 2, max: null },
    });
    const query = "?activity=hike&barrier-free=only&barrier-free-max=1";
    expect(
      tourSearchQuery(parseTourSearch({ activity: "hike", "barrier-free": "only", "barrier-free-max": "1" })),
    ).toBe(query);
  });

  it("reads the grades as places on the activity's scale, open at its ends", () => {
    const grade = (activity: string, min: string, max: string) =>
      parseTourSearch({ activity, "grade-min": min, "grade-max": max }).grade;
    expect(grade("ski-tour", "2", "3")).toEqual({ min: 2, max: 3 });
    expect(grade("ski-tour", "3", "2")).toEqual({ min: 2, max: 3 });
    // L … EX are seven, T1 … T6 six.
    expect(grade("ski-tour", "1", "7")).toEqual(OPEN);
    expect(grade("ski-tour", "1", "6")).toEqual({ min: null, max: 6 });
    expect(grade("hike", "1", "6")).toEqual(OPEN);
    // Only the easiest, only the hardest.
    expect(grade("hike", "1", "1")).toEqual({ min: null, max: 1 });
    expect(grade("hike", "6", "6")).toEqual({ min: 6, max: null });
  });

  it("reads the chosen activity's slider from the form without JavaScript, which submits them all", () => {
    const params = {
      "grade-min": ["1", "1", "1", "1", "2", "3", "2", "4", "1"],
      "grade-max": ["6", "7", "6", "8", "7", "4", "3", "6", "6"],
    };
    expect(parseTourSearch({ activity: "ski-tour", ...params }).grade).toEqual({ min: 2, max: null });
    expect(parseTourSearch({ activity: "snowshoe-tour", ...params }).grade).toEqual({ min: 3, max: 4 });
    expect(parseTourSearch({ activity: "cross-country-ski", ...params }).grade).toEqual({ min: 2, max: null });
    // Winter hikes have no grades, so no slider either: those after it don't move up.
    expect(parseTourSearch({ activity: "ice-climbing", ...params }).grade).toEqual({ min: 4, max: null });
    expect(parseTourSearch({ activity: "winter-hike", ...params }).grade).toEqual(OPEN);
  });

  it("leaves a range end open at the slider's end", () => {
    expect(parseTourSearch({ "ascent-min": "0", "ascent-max": "2500" }).ascentM).toEqual(OPEN);
  });

  it("accepts the travel limit from its low end", () => {
    expect(parseTourSearch({ "travel-max": "1" }).travelHours).toBe(1);
    expect(parseTourSearch({ "travel-max": "7.5" }).travelHours).toBe(7.5);
  });

  it("swaps a range given the wrong way round", () => {
    expect(parseTourSearch({ "ascent-min": "1200", "ascent-max": "500" }).ascentM).toEqual({ min: 500, max: 1200 });
  });

  it.each([
    ["activity", "paragliding"],
    ["ascent-min", "-5"],
    ["ascent-max", "99999"],
    ["ascent-max", "1250"],
    ["ascent-max", "abc"],
    ["descent-max", "1250"],
    ["grade-max", "0"],
    ["grade-min", "8"],
    ["grade-min", "WS"],
    ["type", "loop"],
    ["unknown", "hide"],
    ["reports", "all"],
    ["page", "0"],
    ["page", "1.5"],
    ["page", "1e300"],
    ["date", "2027-02-30"],
    ["date", "16.01.2027"],
    ["travel-max", "0.5"],
    ["travel-max", "8"],
    ["travel-max", "2.25"],
    ["sort", "duration"],
    ["order", "up"],
    ["weather", "poor"],
    ["conditions", "great"],
    // Filters the app no longer has: old links and remembered filters still load.
    ["hoursMax", "6"],
    ["snowshoeing-scale", "WT1"],
    ["activity", "rock_climbing"],
    ["skiGrade", "WS"],
    ["grade", "WS"],
    ["travelMax", "4"],
    ["buffer", "0"],
    ["leave", "07:30"],
    ["home", "21:00"],
  ])("ignores %s=%j", (key, value) => {
    expect(parseTourSearch({ [key]: value })).toEqual(parseTourSearch({}));
  });

  it("has no last page: the results clamp a page past the end", () => {
    expect(parseTourSearch({ page: "250" }).page).toBe(250);
  });
});

it("limits the length only of activities whose sources state one", () => {
  const search = (activity: string) => parseTourSearch({ activity, "distance-max": "12" });
  expect(tourSearchQuery(search("hike"))).toBe("?activity=hike&distance-max=12");
  expect(tourSearchQuery(search("cycling-tour"))).toBe("?activity=cycling-tour&distance-max=12");
  expect(search("ski-tour").distanceKm).toEqual(OPEN);
});

it("limits the length within the range of the activity", () => {
  const upTo = (activity: string, km: string | string[]) =>
    parseTourSearch({ activity, "distance-max": km }).distanceKm.max;
  expect(upTo("cycling-tour", "45")).toBe(45);
  // At or beyond the slider's end, the filter is open.
  expect(upTo("hike", "45")).toBeNull();
  expect(upTo("winter-hike", "15")).toBeNull();
  // The form without JavaScript submits every activity's slider: a hike's end is no limit for a ride.
  const submitted = MEASURED_ACTIVITIES.map((activity) => String(distanceBounds(activity).max));
  expect(upTo("cycling-tour", submitted)).toBeNull();
  expect(upTo("hike", submitted.with(MEASURED_ACTIVITIES.indexOf("hiking"), "12"))).toBe(12);
});

it("lists closed tours on request only for activities that show closures", () => {
  const search = (activity: string) => parseTourSearch({ activity, closed: "any" });
  expect(search("hike").withClosed).toBe(true);
  expect(tourSearchQuery(search("hike"))).toBe("?activity=hike&closed=any");
  expect(search("ski-tour").withClosed).toBe(false);
});

describe("tourSearchQuery", () => {
  it("round-trips a search", () => {
    const search = parseTourSearch({
      activity: "ski-tour",
      q: "piz & co",
      "grade-min": "2",
      "grade-max": "3",
      "ascent-min": "800",
      "descent-max": "900",
      connection: "any",
      reports: "recent",
      date: "2027-01-16",
      from: "8509000",
      "travel-max": "5",
      sort: "name",
      order: "desc",
    });
    const query = tourSearchQuery(search, 2);
    expect(query).toBe(
      "?date=2027-01-16&from=8509000&activity=ski-tour&q=piz+%26+co&grade-min=2&grade-max=3&ascent-min=800&descent-max=900&connection=any" +
        "&reports=recent&travel-max=5&sort=name&order=desc&page=2",
    );
    const params = new URLSearchParams(query);
    const record = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
    expect(parseTourSearch(record)).toEqual({ ...search, page: 2 });
  });

  it("leaves out defaults", () => {
    expect(tourSearchQuery(parseTourSearch({ activity: "hike" }))).toBe("?activity=hike");
  });
});

describe("dates and times", () => {
  it("finds the next day across months and years", () => {
    expect(nextDay("2026-12-14")).toBe("2026-12-15");
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
    expect(nextDay("2028-02-28")).toBe("2028-02-29");
  });

  it("takes today's date in Switzerland, not UTC", () => {
    expect(swissDate(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
    expect(swissDate(new Date("2026-06-30T21:59:00Z"))).toBe("2026-06-30");
  });
});

describe("dateChoices", () => {
  it("offers today up to the last date with travel times", () => {
    expect(dateChoices("2026-12-14", "2026-12-17", "2026-12-15")).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ]);
  });

  it("offers at least tomorrow, and a chosen date outside the range", () => {
    expect(dateChoices("2026-12-14", null, "2026-12-15")).toEqual(["2026-12-14", "2026-12-15"]);
    expect(dateChoices("2026-12-14", null, "2027-01-02")).toEqual(["2026-12-14", "2026-12-15", "2027-01-02"]);
  });
});

it("puts only the day and the station in the address of a tour's page", () => {
  const search = parseTourSearch({ activity: "hike", weather: "any", date: "2026-12-22", from: "8509000" });
  expect(tourPagePath(7, search)).toBe("/tour/7?date=2026-12-22&from=8509000");
  expect(tourPagePath(7, parseTourSearch({ activity: "hike" }))).toBe("/tour/7");
});

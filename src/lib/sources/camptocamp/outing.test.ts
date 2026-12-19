import { describe, expect, it } from "vitest";
import outing1864292 from "./fixtures/outing-1864292.json";
import outing1725686 from "./fixtures/outing-1725686.json";
import listing from "./fixtures/outings-skitouring-2026-12-16.json";
import { parseOuting, parseOutingList } from "./outing";

describe("parseOutingList", () => {
  it("reads the IDs and the total", () => {
    const page = parseOutingList(listing);
    expect(page.total).toBe(71);
    expect(page.ids).toHaveLength(5);
    expect(page.ids[0]).toBe(1974820);
  });
});

describe("parseOuting", () => {
  it("keeps the stated values and the routes", () => {
    expect(parseOuting(outing1864292)).toEqual({
      id: 1864292,
      url: "https://www.camptocamp.org/outings/1864292",
      date: "2026-01-17",
      rating: "good",
      snowFromM: 1530,
      routeIds: [1190193],
      activities: ["skitouring"],
    });
  });

  it("reads an average rating", () => {
    expect(parseOuting(outing1725686)?.rating).toBe("average");
  });

  it("leaves out what the reporter didn't give", () => {
    const report = parseOuting({ ...outing1864292, condition_rating: null, elevation_up_snow: undefined });
    expect(report).toMatchObject({ rating: null, snowFromM: null });
  });

  it("names each tour type of the outing once", () => {
    expect(parseOuting({ ...outing1864292, activities: ["hiking"] })?.activities).toEqual(["hiking"]);
    const alpine = parseOuting({ ...outing1864292, activities: ["mountain_climbing", "snow_ice_mixed"] });
    expect(alpine?.activities).toEqual(["mountaineering"]);
  });

  it("is null for an outing without an imported activity", () => {
    expect(parseOuting({ ...outing1864292, activities: ["mountain_biking", "paragliding"] })).toBeNull();
  });

  it("is null for a record of another shape", () => {
    expect(parseOuting({ document_id: 1 })).toBeNull();
    expect(parseOuting({ ...outing1864292, condition_rating: "splendid" })).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { ACTIVITIES, gradesOf, parseTourQuery } from "./tour-search";
import { findTourType, gradeSearchPath, tourTypePath, typeSearchPath } from "./tour-type-pages";

describe("the addresses of the tour types' pages", () => {
  it("are the search's names in the plural, if they have one: changing one breaks links and search results", () => {
    expect(new Set(ACTIVITIES.map(tourTypePath))).toEqual(
      new Set([
        "/tours/ski-tours",
        "/tours/snowshoe-tours",
        "/tours/winter-hikes",
        "/tours/cross-country-ski",
        "/tours/hikes",
        "/tours/via-ferrata-tours",
        "/tours/high-alpine-tours",
        "/tours/climbing",
        "/tours/ice-climbing",
        "/tours/cycling-tours",
        "/tours/mountain-bike-tours",
      ]),
    );
  });

  it("lead back to the type, and no others do", () => {
    expect(findTourType("mountain-bike-tours")).toBe("mountain_biking");
    expect(findTourType("mountain-bike-tour")).toBeUndefined();
  });
});

describe("the links into the search", () => {
  it.each(ACTIVITIES)("name the type: %s", (activity) => {
    expect(parseTourQuery(typeSearchPath(activity).slice(1)).activity).toBe(activity);
  });

  it("ask for every tour of a grade, whatever the day is like", () => {
    const last = gradesOf("hiking").length;
    const searchOf = (place: number) => parseTourQuery(gradeSearchPath("hiking", place).slice(1));
    expect(searchOf(2)).toMatchObject({
      activity: "hiking",
      grade: { min: 2, max: 2 },
      minWeather: "any",
      minConditions: "any",
      withoutConnection: true,
      withClosed: true,
    });
    expect(searchOf(1).grade).toEqual({ min: null, max: 1 });
    expect(searchOf(last).grade).toEqual({ min: last, max: null });
  });
});

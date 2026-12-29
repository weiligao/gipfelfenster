import { describe, expect, it } from "vitest";
import { liftWebsites, type LiftSources } from "./lifts";

const at = (north: number) => ({ lon: 8, lat: 46 + north / 111_195 });
const lift = (id: number, north: number) => ({ id, position: at(north) });
const stop = (id: string, company: string, north: number) => ({ id, company, position: at(north) });

const NONE: LiftSources = { stops: [], openStreetMap: [], timetable: new Map() };

describe("liftWebsites", () => {
  it("has a lift's own page, and the site's home page for the company's other lifts", () => {
    const { openstreetmap } = liftWebsites([lift(1, 0), lift(2, 5000), lift(3, 9000)], {
      ...NONE,
      stops: [stop("a", "7", 20), stop("b", "7", 5020), stop("c", "8", 9020)],
      openStreetMap: [{ position: at(100), url: "https://titlis.ch/de/ice-flyer" }],
    });
    expect([...openstreetmap]).toEqual([
      [1, "https://titlis.ch/de/ice-flyer"],
      [2, "https://titlis.ch/"],
    ]);
  });

  it("has the timetable's website of the lift's stop, or of the company's other stops", () => {
    const { timetable } = liftWebsites([lift(1, 0), lift(2, 5000), lift(3, 9000)], {
      ...NONE,
      stops: [stop("a", "7", 20), stop("b", "7", 5020), stop("c", "8", 9020)],
      timetable: new Map([["a", "https://company.ch/"]]),
    });
    expect([...timetable]).toEqual([
      [1, "https://company.ch/"],
      [2, "https://company.ch/"],
    ]);
  });

  it("keeps a village's website from the other cable cars under Valais's shared number", () => {
    const { openstreetmap, timetable } = liftWebsites([lift(1, 0), lift(2, 5000)], {
      stops: [stop("a", "830", 0), stop("b", "830", 5000)],
      openStreetMap: [{ position: at(0), url: "https://lgj.ch/" }],
      timetable: new Map([["a", "https://jeizinen.ch/"]]),
    });
    expect([...openstreetmap]).toEqual([[1, "https://lgj.ch/"]]);
    expect([...timetable]).toEqual([[1, "https://jeizinen.ch/"]]);
  });

  it("has the list by hand for its companies, and nothing for a lift too far from any stop", () => {
    const websites = liftWebsites([lift(1, 0), lift(2, 5000)], { ...NONE, stops: [stop("a", "596", 190)] });
    expect([...websites["by-hand"]]).toEqual([[1, "https://www.aletscharena.ch/"]]);
  });
});

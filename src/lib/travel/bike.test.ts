import { describe, expect, it } from "vitest";
import { BIKE_NOTE, NO_BIKES, bikeRule, type BikeTrip } from "./bike";

const TRAIN: BikeTrip = { hints: "", line: "IR13", routeType: 103, agency: "Schweizerische Bundesbahnen SBB" };
const BUS: BikeTrip = { hints: "", line: "31", routeType: 700, agency: "VBZ" };
const POSTBUS: BikeTrip = { ...BUS, agency: "PostAuto AG" };
/** A Saturday in the season. */
const DATE = "20270710";

describe("bikeRule", () => {
  it("reads the timetable's codes among others", () => {
    expect(bikeRule({ ...TRAIN, hints: "2 NF VN" }, DATE)).toBe(NO_BIKES);
    expect(bikeRule({ ...TRAIN, line: "EC", hints: "VR" }, "20270112")).toBe(BIKE_NOTE.reservation);
    expect(bikeRule({ ...POSTBUS, hints: "NF VS" }, DATE)).toBe(BIKE_NOTE.reservation);
    expect(bikeRule({ ...TRAIN, hints: "VB" }, DATE)).toBe(BIKE_NOTE.ifSpace);
  });

  it("lets the stricter of two codes count", () => {
    expect(bikeRule({ ...BUS, hints: "VB VN" }, DATE)).toBe(NO_BIKES);
    expect(bikeRule({ ...TRAIN, hints: "VB VR" }, DATE)).toBe(BIKE_NOTE.reservation);
  });

  it("without a code, trains take bikes, PostBus if there is space, and others don't say", () => {
    expect(bikeRule(TRAIN, DATE)).toBe(0);
    expect(bikeRule(POSTBUS, DATE)).toBe(BIKE_NOTE.ifSpace);
    expect(bikeRule(BUS, DATE)).toBe(BIKE_NOTE.notStated);
    expect(bikeRule({ ...BUS, routeType: 1300 }, DATE)).toBe(BIKE_NOTE.notStated);
  });

  describe("on InterCity lines, by SBB's rule for the date instead of the mark", () => {
    const needed = (line: string, date: string, hints = "VR") =>
      bikeRule({ ...TRAIN, line, hints }, date) === BIKE_NOTE.reservation;

    it("asks for a reservation every day of the season on IC2, 21, 5 and 51", () => {
      for (const line of ["IC2", "IC21", "IC5", "IC51"]) {
        // The days around the season's start and end, and a Tuesday.
        const days = ["20270320", "20270321", "20270713", "20271031", "20271101"];
        expect(days.map((date) => needed(line, date))).toEqual([false, true, true, true, false]);
      }
    });

    it("asks for one on the other lines from Friday to Sunday", () => {
      const week = ["12", "13", "14", "15", "16", "17", "18"].map((day) => needed("IC1", `202707${day}`));
      expect(week).toEqual([false, false, false, false, true, true, true]);
      // Marked or not.
      expect(needed("IC1", DATE, "")).toBe(true);
    });

    it("asks for one there on the holidays, but not on the days around them", () => {
      // 2027: Easter on 28 March, Ascension on 6 May, Whit Monday on 17 May. 2028: Easter on 16 April.
      const holidays = ["20270325", "20270329", "20270505", "20270506", "20270517", "20280413", "20280417", "20280801"];
      expect(holidays.filter((date) => !needed("IC8", date))).toEqual([]);
      const others = ["20270324", "20270330", "20270504", "20270518", "20280731"];
      expect(others.filter((date) => needed("IC8", date))).toEqual([]);
    });
  });
});

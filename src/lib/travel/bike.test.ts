import { describe, expect, it } from "vitest";
import { BIKE_NOTE, NO_BIKES, bikeRule } from "./bike";

const TRAIN = 109;
const BUS = 700;

describe("bikeRule", () => {
  it("reads the timetable's codes among others", () => {
    expect(bikeRule("2 NF VN", TRAIN, "SBB")).toBe(NO_BIKES);
    expect(bikeRule("VR", TRAIN, "SBB")).toBe(BIKE_NOTE.reservation);
    expect(bikeRule("NF VS", BUS, "PostAuto AG")).toBe(BIKE_NOTE.reservation);
    expect(bikeRule("VB", TRAIN, "SBB")).toBe(BIKE_NOTE.ifSpace);
  });

  it("lets the stricter of two codes count", () => {
    expect(bikeRule("VB VN", BUS, "VBZ")).toBe(NO_BIKES);
    expect(bikeRule("VB VR", TRAIN, "SBB")).toBe(BIKE_NOTE.reservation);
  });

  it("without a code, trains take bikes, PostBus if there is space, and others don't say", () => {
    expect(bikeRule("", TRAIN, "SBB")).toBe(0);
    expect(bikeRule("NF", BUS, "PostAuto AG")).toBe(BIKE_NOTE.ifSpace);
    expect(bikeRule("", BUS, "VBZ")).toBe(BIKE_NOTE.notStated);
    expect(bikeRule("", 1300, "Seilbahn")).toBe(BIKE_NOTE.notStated);
  });
});

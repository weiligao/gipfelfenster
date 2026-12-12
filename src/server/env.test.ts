import { describe, expect, it } from "vitest";
import { homeStations } from "./env";

describe("homeStations", () => {
  it("is empty when the variable is missing or blank", () => {
    expect(homeStations({})).toEqual([]);
    expect(homeStations({ HOME_STATIONS: "  " })).toEqual([]);
  });

  it("splits a comma-separated list and trims each ID", () => {
    expect(homeStations({ HOME_STATIONS: "8503000, 8503006 ,," })).toEqual(["8503000", "8503006"]);
  });
});

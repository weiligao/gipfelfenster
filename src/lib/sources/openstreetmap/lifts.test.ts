import { describe, expect, it } from "vitest";
import { parseLifts } from "./lifts";

const line = {
  type: "way",
  id: 1,
  geometry: [
    { lat: 46.1, lon: 8.1 },
    { lat: 46.2, lon: 8.2 },
    { lat: 46.3, lon: 8.3 },
  ],
  tags: { aerialway: "gondola", website: "http://a.ch/" },
};

describe("parseLifts", () => {
  it("reads both ends of a line, and a station", () => {
    const station = { type: "node", id: 2, lat: 46.5, lon: 8.5, tags: { aerialway: "station", url: "b.ch" } };
    expect(parseLifts({ elements: [line, station] })).toEqual([
      { position: { lat: 46.1, lon: 8.1 }, url: "http://a.ch/" },
      { position: { lat: 46.3, lon: 8.3 }, url: "http://a.ch/" },
      { position: { lat: 46.5, lon: 8.5 }, url: "https://b.ch/" },
    ]);
  });

  it("leaves out sites that only describe the lift", () => {
    const described = { ...line, tags: { ...line.tags, website: "https://www.bergbahnen.org/de/bahn/1" } };
    expect(parseLifts({ elements: [described] })).toEqual([]);
  });
});

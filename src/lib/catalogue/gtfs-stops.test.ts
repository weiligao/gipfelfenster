import { describe, expect, it } from "vitest";
import { parseStops } from "./gtfs-stops";

// Rows in the format of the Swiss GTFS feed (2026/27), with a BOM before the header.
const STOPS = `﻿stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station,platform_code,original_stop_id,didok
"Parentch:1:sloid:11457","Andermatt, Altkirch","46.63990376","8.59344570","1","","","ch:1:sloid:11457","8511457"
"ch:1:sloid:11457:0:1","Andermatt, Altkirch","46.63990376","8.59344570","","Parentch:1:sloid:11457","1","","8511457"
"ch:1:sloid:258","Bern Münsterplattform","46.94665406","7.45239665","","","","ch:1:sloid:258","8500258"
"Parent8014228","Karlsruhe ""Hbf""","48.99351443","8.40218540","1","","","8014228","8014228"
"Parentbroken","No position","","x","1","","","","8599999"
`;

describe("parseStops", () => {
  it("keeps stations and stops without a parent, keyed by stop number", () => {
    expect(parseStops(STOPS)).toEqual([
      { id: "8511457", name: "Andermatt, Altkirch", lat: 46.63990376, lon: 8.5934457 },
      { id: "8500258", name: "Bern Münsterplattform", lat: 46.94665406, lon: 7.45239665 },
      { id: "8014228", name: 'Karlsruhe "Hbf"', lat: 48.99351443, lon: 8.4021854 },
    ]);
  });

  it("reads Windows line endings and keeps the first of two rows with the same number", () => {
    const lines = STOPS.split("\n");
    const twice = [...lines.slice(0, 2), lines[1]?.replace("Altkirch", "Duplicate")].join("\r\n");
    expect(parseStops(twice).map((stop) => stop.name)).toEqual(["Andermatt, Altkirch"]);
  });

  it("fails on a file without the expected columns", () => {
    expect(() => parseStops("stop_id,stop_name\n1,A")).toThrow("no didok column");
  });
});

import { describe, expect, it } from "vitest";
import { forecastVillage, matchingForecastPoint, parseForecastPoints, parseForecastVillages } from "./points";

// The header and a station, a postcode area and two points of interest, as in the real list
// (the postcode area's labels, which aren't read, all in German).
const CSV = [
  "point_id;point_type_id;station_abbr;postal_code;point_name;point_type_de;point_type_fr;point_type_it;point_type_en;point_height_masl;point_coordinates_lv95_east;point_coordinates_lv95_north;point_coordinates_wgs84_lat;point_coordinates_wgs84_lon",
  "1;1;ARO;;Arosa;Station;Station;Stazione;Station;1878.0;2771031.0;1184830.0;46.792661;9.679014",
  "2000;2;;6490;Andermatt;Zentrum Postleitzahl;Zentrum Postleitzahl;Zentrum Postleitzahl;Postal code center;1447.0;2688000.0;1165000.0;46.6355;8.5963",
  "605;3;;;Oberalppass;Point of Interest;Point of Interest;Point of Interest;Point of Interest;2044.0;2694338.0;1168234.0;46.658669;8.671208",
  "781;3;;;Six Madun;Point of Interest;Point of Interest;Point of Interest;Point of Interest;2928.0;2693824.0;1164205.0;46.622506;8.663675",
  "",
].join("\r\n");

describe("parseForecastPoints", () => {
  it("keeps only the points of interest", () => {
    expect(parseForecastPoints(CSV)).toEqual([
      { name: "Oberalppass", elevationM: 2044, position: { lon: 8.671208, lat: 46.658669 } },
      { name: "Six Madun", elevationM: 2928, position: { lon: 8.663675, lat: 46.622506 } },
    ]);
  });

  it("names a missing column", () => {
    expect(() => parseForecastPoints("point_id;point_name\n")).toThrow("point_type_id");
  });
});

describe("parseForecastVillages", () => {
  it("keeps only the postcode areas", () => {
    expect(parseForecastVillages(CSV)).toEqual([
      { name: "Andermatt", postcode: "6490", position: { lon: 8.5963, lat: 46.6355 } },
    ]);
  });
});

describe("forecastVillage", () => {
  const at = (name: string, postcode: string, lat: number) => ({ name, postcode, position: { lon: 8.9, lat } });
  const villages = [at("Gibswil-Ried", "8498", 47.31), at("Fischenthal", "8497", 47.311), at("Berzona", "6661", 46.2)];

  it("takes MeteoSwiss's village where it names the locality differently", () => {
    expect(forecastVillage(at("Gibswil", "8498", 47.311), villages).name).toBe("Gibswil-Ried");
  });

  it("keeps a locality MeteoSwiss lists, even with another village closer", () => {
    const evolene = [at("Lana (Evolène)", "1983", 46.1), at("Evolène", "1983", 46.11)];
    expect(forecastVillage(at("Evolène", "1983", 46.101), evolene).name).toBe("Evolène");
  });

  it("doesn't take another village farther away", () => {
    expect(forecastVillage(at("Gresso", "6661", 46.24), villages).name).toBe("Gresso");
  });
});

describe("matchingForecastPoint", () => {
  const points = parseForecastPoints(CSV);
  const sixMadun = { lon: 8.6637, lat: 46.6225 };

  it("finds the point of interest at the waypoint", () => {
    expect(matchingForecastPoint(sixMadun, 2928, points)?.name).toBe("Six Madun");
  });

  it("matches without an elevation", () => {
    expect(matchingForecastPoint(sixMadun, null, points)?.name).toBe("Six Madun");
  });

  it("skips a point more than 300 m away", () => {
    expect(matchingForecastPoint({ lon: 8.6637, lat: 46.6265 }, 2928, points)).toBeNull();
  });

  it("skips a point at a different height", () => {
    expect(matchingForecastPoint(sixMadun, 2700, points)).toBeNull();
  });
});

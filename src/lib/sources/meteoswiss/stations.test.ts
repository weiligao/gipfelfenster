import { describe, expect, it } from "vitest";
import {
  latestMeteoSwissDepth,
  parseMeteoSwissStations,
  stationDataUrl,
  stationListUrl,
  stationPageUrl,
} from "./stations";

// As in MeteoSwiss's files of 16 December 2026, cut to the columns and rows these tests need
// (the station list has 24 columns; the parser reads them by name).
const STATIONS = [
  "station_abbr;station_name;station_height_masl;station_coordinates_wgs84_lat;station_coordinates_wgs84_lon",
  "GUE;Gütsch ob Andermatt;2283.0;46.652;8.616",
  "ANT;Andermatt;1438.0;46.631;8.581",
  "OLD;Stopped long ago;1500.0;46.5;8.5",
  "",
].join("\r\n");

const INVENTORY = [
  "station_abbr;parameter_shortname;meas_cat_nr;data_since;data_till;owner",
  "GUE;htoauts0;1;01.01.2010 00:00;;MeteoSchweiz",
  "GUE;tre200s0;1;01.01.1981 00:00;;MeteoSchweiz",
  "ANT;tre200s0;1;01.01.1981 00:00;;MeteoSchweiz",
  "OLD;htoauts0;1;01.01.1990 00:00;31.12.2005 23:50;MeteoSchweiz",
  "",
].join("\r\n");

describe("parseMeteoSwissStations", () => {
  it("keeps the stations that still measure the network's snow depth", () => {
    expect(parseMeteoSwissStations(STATIONS, INVENTORY, "meteoswiss-automatic")).toEqual([
      {
        network: "meteoswiss-automatic",
        code: "GUE",
        name: "Gütsch ob Andermatt",
        elevationM: 2283,
        position: { lon: 8.616, lat: 46.652 },
      },
    ]);
  });
});

describe("latestMeteoSwissDepth", () => {
  it("takes the automatic station's latest value of the day (UTC)", () => {
    const csv = [
      "station_abbr;reference_timestamp;tre200s0;htoauts0",
      "GUE;16.12.2026 07:10;3.0;46",
      "GUE;16.12.2026 07:20;3.1;47",
      "GUE;16.12.2026 07:30;2.9;",
      "",
    ].join("\n");
    expect(latestMeteoSwissDepth(csv, "meteoswiss-automatic")).toEqual({
      depthCm: 47,
      measuredAt: "2026-12-16T07:20:00.000Z",
    });
  });

  it("dates a manual station's day at its 06 UTC reading", () => {
    const csv = [
      "station_abbr;reference_timestamp;rre150d0;hns000d0;hto000d0",
      "ANT;14.12.2026 00:00;0;0;44",
      "ANT;15.12.2026 00:00;;;40",
      "",
    ].join("\n");
    expect(latestMeteoSwissDepth(csv, "meteoswiss-manual")).toEqual({
      depthCm: 40,
      measuredAt: "2026-12-15T06:00:00.000Z",
    });
  });

  it("is null for a file with no snow depth yet", () => {
    expect(
      latestMeteoSwissDepth("station_abbr;reference_timestamp;rre150d0;hns000d0;hto000d0\n", "meteoswiss-manual"),
    ).toBeNull();
  });
});

describe("URLs", () => {
  it("points to the open data files and the station's page", () => {
    expect(stationListUrl("meteoswiss-manual")).toBe(
      "https://data.geo.admin.ch/ch.meteoschweiz.ogd-nime/ogd-nime_meta_stations.csv",
    );
    expect(stationDataUrl("meteoswiss-automatic", "GUE")).toBe(
      "https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/gue/ogd-smn_gue_t_now.csv",
    );
    expect(stationDataUrl("meteoswiss-manual", "ANT")).toBe(
      "https://data.geo.admin.ch/ch.meteoschweiz.ogd-nime/ant/ogd-nime_ant_d_recent.csv",
    );
    expect(stationPageUrl("meteoswiss-manual", "HOY", "de")).toBe(
      "https://www.meteoschweiz.admin.ch/service-und-publikationen/applikationen/messwerte.html#param=messwerte-gesamtschnee-1d&station=HOY&table=false",
    );
    expect(stationPageUrl("meteoswiss-automatic", "GUE", "en")).toBe(
      "https://www.meteoswiss.admin.ch/services-and-publications/applications/measurement-values.html#param=messwerte-schneehoehe-automatisch-10min&station=GUE&table=false",
    );
  });
});

import { expect, it } from "vitest";
import { gpxFileName, toCombinedGpx, toGpx } from "./gpx";

it("writes the route, its waypoints and where they come from", () => {
  const gpx = toGpx({
    title: "Punta <Nord> & Süd",
    source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/1/de?a=1&b=2" },
    license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
    line: [
      [8.5, 46.6, 1200.4],
      [8.6, 46.7],
    ],
    waypoints: [
      { name: "Gipfel", kind: "summit", end: null, elevationM: 2928, position: { lon: 8.6, lat: 46.7 } },
      { name: "Start", kind: "access-point", end: "start", elevationM: null, position: { lon: 8.5, lat: 46.6 } },
    ],
  });
  const link = '<link href="https://www.camptocamp.org/routes/1/de?a=1&amp;b=2"><text>Camptocamp</text></link>';
  expect(gpx.split("\n")).toEqual([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Gipfelfenster" xmlns="http://www.topografix.com/GPX/1/1">',
    '<metadata><name>Punta &lt;Nord&gt; &amp; Süd</name><copyright author="Camptocamp">' +
      `<license>https://creativecommons.org/licenses/by-sa/3.0/</license></copyright>${link}</metadata>`,
    '<wpt lat="46.7" lon="8.6"><ele>2928</ele><name>Gipfel</name></wpt>',
    '<wpt lat="46.6" lon="8.5"><name>Start</name></wpt>',
    `<trk><name>Punta &lt;Nord&gt; &amp; Süd</name>${link}<trkseg>`,
    '<trkpt lat="46.6" lon="8.5"><ele>1200</ele></trkpt>',
    '<trkpt lat="46.7" lon="8.6"></trkpt>',
    "</trkseg></trk>",
    "</gpx>",
    "",
  ]);
});

it("writes several routes as a track each, with its own source, and a shared waypoint once", () => {
  const track = (name: string, lon: number) => ({
    title: name,
    source: { name, url: `https://example.org/${name}` },
    license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
    line: [
      [lon, 46.6],
      [lon + 0.1, 46.7],
    ],
    waypoints: [
      { name: "Hütte", kind: "hut" as const, end: null, elevationM: 2500, position: { lon: 8.6, lat: 46.7 } },
    ],
  });
  const gpx = toCombinedGpx("Deine Tour", [track("A", 8.5), track("B", 8.6)]);
  expect(gpx.match(/<wpt /g)).toHaveLength(1);
  expect(gpx.match(/<trkpt [^>]*>/g)).toEqual([
    '<trkpt lat="46.6" lon="8.5">',
    '<trkpt lat="46.7" lon="8.6">',
    '<trkpt lat="46.6" lon="8.6">',
    '<trkpt lat="46.7" lon="8.7">',
  ]);
  expect(
    [...gpx.matchAll(/<trk><name>(.*?)<\/name><src>(.*?)<\/src><link href="(.*?)">/g)].map((m) => m.slice(1)),
  ).toEqual(
    ["A", "B"].map((name) => [
      name,
      `${name}, CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/`,
      `https://example.org/${name}`,
    ]),
  );
});

it("names the file after the tour", () => {
  expect(gpxFileName("Pigne d'Arolla: Von Süden")).toBe("pigne-d-arolla-von-suden.gpx");
  expect(gpxFileName("«…»")).toBe("tour.gpx");
});

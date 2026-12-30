// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { de } from "@/lib/i18n/de";
import type { PointDay } from "@/lib/weather/day";
import { tourPlaces, tourWeather } from "@/lib/weather/tour";
import { WaypointTable } from "./WeatherDetails";

const SKI = ACTIVITY_PROFILES.skitouring;

const day = (afternoon: Partial<PointDay["halves"][number]>, snowDepthCm = 80): PointDay => ({
  halves: [
    { code: 0, rainMmH: 0, gustKmh: 10, windChillC: -2, maxTempC: 0, maxLpi: 0 },
    { code: 0, rainMmH: 0, gustKmh: 10, windChillC: -2, maxTempC: 0, maxLpi: 0, ...afternoon },
  ],
  snowDepthCm,
  freshSnowCm: 0,
  rainBeforeMm: 0,
  rainEarlierMm: 0,
  iceDays: null,
});

/** The cells the table marks, as "rating: what is read out", in the wide table (rendered first). */
function marked(html: string) {
  const wide = new DOMParser().parseFromString(html, "text/html").querySelector("table");
  return [...(wide?.querySelectorAll<HTMLElement>("td[data-rating]") ?? [])].map(
    (cell) => `${cell.dataset.rating}: ${cell.textContent}`,
  );
}

describe("WaypointTable", () => {
  it("marks every fair and poor value, below the rating's level too, and no good one", () => {
    const tour = {
      id: 7,
      aspects: [],
      routeType: "round-trip" as const,
      waypointOrder: null,
      accessPoints: [{ id: 1, kind: "stop" as const, name: "Dorf", elevationM: 1450, forecastPage: null }],
      points: [{ id: 2, kind: "summit" as const, name: "Gipfel", elevationM: 2900, forecastPage: null }],
    };
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      // A poor gust on the summit, a little snow falling in the village: fair.
      points: new Map([
        [1, day({ rainMmH: 0.2 })],
        [2, day({ gustKmh: 90 })],
      ]),
    };
    const value = tourWeather(tour, weather, SKI, null);
    const waypoints = tourPlaces(tour, weather, SKI, null);
    if (!value) {
      throw new Error("no weather");
    }
    expect(value.weather.rating).toBe("poor");
    const html = renderToStaticMarkup(
      <WaypointTable
        waypoints={waypoints}
        ways={() => null}
        weather={{
          value,
          source: { name: "MeteoSchweiz", url: "https://www.meteoswiss.admin.ch" },
          license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
          asOf: "2026-12-14T04:40:00Z",
          method: "calculated",
        }}
        profile={SKI}
        messages={de}
      />,
    );
    const marks = marked(html);
    expect(marks).toHaveLength(2);
    expect(marks[0]).toBe("fair: 0.2 (Mittel)");
    expect(marks[1]).toBe("poor: 90 (Schlecht)");
    // The reasons are in the rating's note, not on the cells.
    expect(html).not.toContain("Böen 90");
  });

  it("titles a weather icon with its waypoint, but not a marked one", () => {
    const tour = {
      id: 7,
      aspects: [],
      routeType: "round-trip" as const,
      waypointOrder: null,
      accessPoints: [{ id: 1, kind: "stop" as const, name: "Dorf", elevationM: 1450, forecastPage: null }],
      points: [{ id: 2, kind: "summit" as const, name: "Gipfel", elevationM: 2900, forecastPage: null }],
    };
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      // Fog on the summit in the afternoon.
      points: new Map([
        [1, day({})],
        [2, day({ code: 45 })],
      ]),
    };
    const value = tourWeather(tour, weather, SKI, null);
    const waypoints = tourPlaces(tour, weather, SKI, null);
    if (!value) {
      throw new Error("no weather");
    }
    const html = renderToStaticMarkup(
      <WaypointTable
        waypoints={waypoints}
        ways={() => null}
        weather={{
          value,
          source: { name: "MeteoSchweiz", url: "https://www.meteoswiss.admin.ch" },
          license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
          asOf: "2026-12-14T04:40:00Z",
          method: "calculated",
        }}
        profile={SKI}
        messages={de}
      />,
    );
    const [fog] = marked(html);
    expect(fog).toBe("fair: Nebel (Mittel)");
    expect(html).not.toMatch(/title="Nebel/);
    expect(html).toMatch(/title="Sonnig \(Haltestelle Dorf/);
  });

  it("links a hut's website, or says that it is the SAC's page", () => {
    const hut = (id: number, name: string) => ({
      id,
      kind: "hut" as const,
      name,
      elevationM: 2500,
      forecastPage: null,
    });
    const tour = {
      id: 7,
      routeType: "round-trip" as const,
      waypointOrder: null,
      accessPoints: [],
      points: [hut(1, "Badushütte"), hut(2, "Sewenhütte SAC"), hut(3, "Hütte ohne Website")],
    };
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      points: new Map([
        [1, day({})],
        [2, day({})],
        [3, day({})],
      ]),
    };
    const links = {
      data: {
        1: { url: "https://www.badushuette.ch/", source: "openstreetmap" as const },
        2: { url: "https://www.sac-cas.ch/x", source: "sac" as const },
      },
      asOf: "2026-12-08T04:20:00Z",
    };
    const value = tourWeather(tour, weather, SKI, null, null, links);
    const waypoints = tourPlaces(tour, weather, SKI, null, null, links);
    if (!value) {
      throw new Error("no weather");
    }
    const html = renderToStaticMarkup(
      <WaypointTable
        waypoints={waypoints}
        ways={() => null}
        weather={{
          value,
          source: { name: "MeteoSchweiz", url: "https://www.meteoswiss.admin.ch" },
          license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
          asOf: "2026-12-14T04:40:00Z",
          method: "calculated",
        }}
        profile={SKI}
        messages={de}
      />,
    );
    const wide = new DOMParser().parseFromString(html, "text/html").querySelector("table");
    const found = [...(wide?.querySelectorAll("a") ?? [])].map((a) => [a.textContent.split(" ")[0], a.href]);
    expect(found).toEqual([
      ["Website", "https://www.badushuette.ch/"],
      ["SAC-Hüttenseite", "https://www.sac-cas.ch/x"],
    ]);
  });

  it("links each region's avalanche bulletin once, at the first waypoint in the region", () => {
    const point = (id: number, name: string) => ({
      id,
      kind: "summit" as const,
      name,
      elevationM: 2500,
      forecastPage: null,
    });
    const tour = {
      id: 7,
      routeType: "traverse" as const,
      waypointOrder: null,
      accessPoints: [],
      points: [point(1, "Abroad"), point(2, "A1"), point(3, "B1"), point(4, "A2"), point(5, "B2")],
    };
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      points: new Map([1, 2, 3, 4, 5].map((id) => [id, day({})])),
    };
    const region = (name: string) => ({ name, level: 2 as const, subdivision: null, problems: [] });
    const avalanche = {
      publishedAt: "2026-12-14T16:00:00Z",
      regions: { "2223": region("Nördliche Urseren"), "2224": region("Südliches Tavetsch") },
      nodeRegions: { 2: "2223", 3: "2224", 4: "2223", 5: "2224" },
    };
    const value = tourWeather(tour, weather, SKI, avalanche);
    const waypoints = tourPlaces(tour, weather, SKI, avalanche);
    if (!value) {
      throw new Error("no weather");
    }
    const html = renderToStaticMarkup(
      <WaypointTable
        waypoints={waypoints}
        ways={() => null}
        weather={{
          value,
          source: { name: "MeteoSchweiz", url: "https://www.meteoswiss.admin.ch" },
          license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
          asOf: weather.asOf,
          method: "calculated",
        }}
        profile={SKI}
        messages={de}
      />,
    );
    // The wide table and the one for phones.
    for (const table of new DOMParser().parseFromString(html, "text/html").querySelectorAll("table")) {
      const names = [...table.querySelectorAll("th[scope=row], th[scope=rowgroup]")].filter((name) =>
        /2.500 m/.test(name.textContent),
      );
      expect(names.map((name) => [...name.querySelectorAll("a")].map((a) => a.href.split("/").at(-1)))).toEqual([
        [],
        ["2223"],
        ["2224"],
        [],
        [],
      ]);
    }
  });

  it("links a forecast or website that waypoints share once, at the first of them", () => {
    const village = { place: "andermatt/6490", locality: "Andermatt" };
    const lift = (id: number, name: string, forecastPage: typeof village | null) => ({
      id,
      kind: "lift" as const,
      name,
      elevationM: 1500,
      forecastPage,
    });
    const tour = {
      id: 7,
      routeType: "traverse" as const,
      waypointOrder: null,
      accessPoints: [],
      points: [lift(1, "Valley", village), lift(2, "Middle", null), lift(3, "Top", village)],
    };
    const weather = { asOf: "2026-12-14T04:40:00Z", points: new Map([1, 2, 3].map((id) => [id, day({})])) };
    const company = { url: "https://www.example.ch/", source: "openstreetmap" as const };
    const links = {
      data: { 1: company, 2: { ...company, url: "https://www.example.ch/other" }, 3: company },
      asOf: "2026-12-08T04:20:00Z",
    };
    const value = tourWeather(tour, weather, SKI, null, null, links);
    const waypoints = tourPlaces(tour, weather, SKI, null, null, links);
    if (!value) {
      throw new Error("no weather");
    }
    const html = renderToStaticMarkup(
      <WaypointTable
        waypoints={waypoints}
        ways={() => null}
        weather={{
          value,
          source: { name: "MeteoSchweiz", url: "https://www.meteoswiss.admin.ch" },
          license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
          asOf: weather.asOf,
          method: "calculated",
        }}
        profile={SKI}
        messages={de}
      />,
    );
    const wide = new DOMParser().parseFromString(html, "text/html").querySelector("table");
    const names = [...(wide?.querySelectorAll("tbody th[scope=row]") ?? [])];
    expect(names.map((name) => [...name.querySelectorAll("a")].map((a) => a.href))).toEqual([
      ["https://www.example.ch/", "https://www.meteoschweiz.admin.ch/lokalprognose/andermatt/6490.html"],
      ["https://www.example.ch/other"],
      [],
    ]);
  });

  it("links a snow station under its nearest waypoint, by name only", () => {
    const tour = {
      id: 7,
      routeType: "round-trip" as const,
      waypointOrder: null,
      accessPoints: [{ id: 1, kind: "stop" as const, name: "Dorf", elevationM: 1450, forecastPage: null }],
      points: [],
    };
    const weather = { asOf: "2026-12-14T04:40:00Z", points: new Map([[1, day({})]]) };
    const station = {
      network: "slf-imis" as const,
      code: "GOS2",
      name: "Hinterbach",
      elevationM: 2116,
      depthCm: 85,
      measuredAt: "2026-12-14T06:00:00.000Z",
    };
    const render = (legId: string) => {
      const value = tourWeather(tour, weather, SKI, null, {
        stations: { "slf-imis:GOS2": station },
        legStations: { [legId]: [{ key: "slf-imis:GOS2", nodeId: 1, distanceKm: 1.2 }] },
      });
      const waypoints = tourPlaces(tour, weather, SKI, null, {
        stations: { "slf-imis:GOS2": station },
        legStations: { [legId]: [{ key: "slf-imis:GOS2", nodeId: 1, distanceKm: 1.2 }] },
      });
      if (!value) {
        throw new Error("no weather");
      }
      const html = renderToStaticMarkup(
        <WaypointTable
          waypoints={waypoints}
          ways={() => null}
          weather={{
            value,
            source: { name: "MeteoSchweiz", url: "https://www.meteoswiss.admin.ch" },
            license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
            asOf: weather.asOf,
            method: "calculated",
          }}
          profile={SKI}
          messages={de}
        />,
      );
      return new DOMParser().parseFromString(html, "text/html");
    };
    const name = render("7").querySelector("th[scope=row]");
    const link = name?.querySelector("a");
    expect(name?.textContent).toMatch(/^.*Dorf, 1.450 m.*Schneestation Hinterbach/);
    expect(name?.textContent).not.toMatch(/85 cm|entfernt/);
    expect(link?.href).toContain("GOS2");
    expect(render("8").body.textContent).not.toContain("Schneestation");
  });
});

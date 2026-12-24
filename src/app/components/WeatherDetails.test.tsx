import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { de } from "@/lib/i18n/de";
import type { PointDay } from "@/lib/weather/day";
import { tourWeather } from "@/lib/weather/tour";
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

/** The cells the table marks, as "rating: note", in the wide table (rendered first). */
function marked(html: string) {
  const wide = html.slice(0, html.indexOf("</table>"));
  return [...wide.matchAll(/data-rating="(\w+)".*?role="dialog".*?<\/button>([^<]*)<\/div>/g)].map(
    ([, rating, note]) => `${rating}: ${note}`,
  );
}

describe("WaypointTable", () => {
  it("marks every fair and poor value, below the rating's level too, and no good one", () => {
    const tour = {
      aspects: [],
      routeType: "round-trip" as const,
      waypointOrder: null,
      accessPoints: [{ id: 1, name: "Dorf", elevationM: 1450, forecastPage: null }],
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
    if (!value) {
      throw new Error("no weather");
    }
    expect(value.weather.rating).toBe("poor");
    const html = renderToStaticMarkup(
      <WaypointTable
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
    expect(marks[0]).toMatch(/^fair: Mittel: Niederschlag 0\.2 mm\/h .*Dorf/);
    expect(marks[1]).toMatch(/^poor: Schlecht: Böen 90 km\/h .*Gipfel/);
    // Read out, not by color alone.
    expect(html).toContain("(Schlecht)");
    expect(html).toContain("(Mittel)");
    // No hover text on them: the note is the one way to the reason.
    expect(html).not.toMatch(/title="[^"]*Böen 90/);
    // The icon column heads, in words in the legend.
    const legend = html.slice(html.indexOf('aria-label="Legende"'));
    expect(legend).toContain("<span>Böen in km/h</span>");
    expect(legend).toContain("<span>Lawinengefahr (Stufe)</span>");
  });

  it("titles every weather icon with its waypoint, and names fog once", () => {
    const tour = {
      aspects: [],
      routeType: "round-trip" as const,
      waypointOrder: null,
      accessPoints: [{ id: 1, name: "Dorf", elevationM: 1450, forecastPage: null }],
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
    if (!value) {
      throw new Error("no weather");
    }
    const html = renderToStaticMarkup(
      <WaypointTable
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
    expect(fog).toMatch(/^fair: Mittel: Nebel \(Gipfel.*\)$/);
    expect(html).not.toContain("Nebel: Nebel");
    expect(html).toMatch(/title="Sonnig \(Start Dorf/);
  });
});

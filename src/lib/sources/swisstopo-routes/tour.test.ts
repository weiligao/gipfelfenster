import { describe, expect, it } from "vitest";
import { lineBlob } from "../line-blob";
import moleson from "./fixtures/snowshoe-4775.json";
import { mapRoute, parseRoutes } from "./tour";

const AS_OF = "2027-01-04T03:47:00.000Z";
const fixture = { ...moleson.row, geom: new Uint8Array(Buffer.from(moleson.geom, "base64")) };

/** 1 km up to the north and, unless told otherwise, back the same way. */
const row = (rest: object = {}, ...parts: [number, number, number][][]) => ({
  ...fixture,
  ascent_altitude: 1000,
  descent_altitude: 1000,
  target_altitude: 2000,
  geom: lineBlob(
    ...(parts.length > 0
      ? parts
      : [
          [
            [2_690_000, 1_165_000, 0] as [number, number, number],
            [2_690_000, 1_166_000, 0] as [number, number, number],
          ],
        ]),
  ),
  ...rest,
});
function map(raw: object, profile: (share: number) => number | null = (share) => 1000 + 1000 * share) {
  const [route] = parseRoutes("ski", [{ ...raw, difficulty_de: "WS+" }]);
  if (!route) {
    throw new Error("No route");
  }
  const count = route.parts.flat().length;
  return mapRoute(
    route,
    Array.from({ length: count }, (_, i) => profile(i / (count - 1))),
    AS_OF,
  );
}
const legOf = (result: ReturnType<typeof map>) => (result.ok ? result.leg : null);

describe("mapRoute", () => {
  it("maps a snowshoe tour with its page in the SAC's route portal", () => {
    const [route] = parseRoutes("snowshoe", [fixture]);
    const result = route && mapRoute(route, moleson.elevations, AS_OF);
    expect(result).toMatchObject({
      ok: true,
      attributes: { sacid: 4775 },
      leg: {
        source: "swisstopo",
        record: { kind: "snowshoe-route", externalId: "snowshoe-4775" },
        activity: "snowshoeing",
        title: "Crête du Moléson: Von Les Rosalys",
        lang: "de",
        url: moleson.row.url_sac_de,
        routeType: "round-trip",
        oneWay: false,
        points: [{ name: "Crête du Moléson", kind: "summit", elevationM: 1913 }],
        ascentM: 810,
        descentM: 810,
        climbMethod: "stated",
        highestPointM: 1913,
        grade: { value: { label: "WT3-", rank: 2.75 }, source: { name: "swisstopo / SAC" }, method: "stated" },
      },
    });
    expect(result).not.toHaveProperty("attributes.geom");
  });

  it("has a place at least every 25 m along the line, for the elevation model", () => {
    const [route] = parseRoutes("ski", [row()]);
    expect(route?.parts[0]).toHaveLength(41);
    expect(route?.parts[0]?.[1]).toEqual([2_690_000, 1_165_025, 0]);
  });

  it("starts at the bottom when the line is drawn from the target down", () => {
    const [up, down] = [legOf(map(row())), legOf(map(row(), (share) => 2000 - 1000 * share))];
    expect(up?.accessPoints).toMatchObject([{ name: "Start", elevationM: 1000 }]);
    expect(down?.accessPoints[0]?.position).toEqual(up?.points[0]?.position);
    expect(down?.points[0]?.position).toEqual(up?.accessPoints[0]?.position);
    expect(down?.line?.[0]?.elevationM).toBe(1000);
  });

  it("is a one-way traverse when it goes on past the target, with the target on the way", () => {
    const over = (share: number) => (share <= 0.5 ? 1000 + 2000 * share : 2000 - 2600 * (share - 0.5));
    const leg = legOf(map(row({ descent_altitude: 1300 }), over));
    expect(leg).toMatchObject({
      routeType: "traverse",
      oneWay: true,
      accessPoints: [{ name: "Start" }, { name: "Ziel" }],
      waypointOrder: { externalIds: ["ski-4775-start", "ski-4775-target", "ski-4775-end"] },
    });
  });

  it("is a round trip when it comes back to the start", () => {
    const loop: [number, number, number][] = [
      [2_690_000, 1_165_000, 0],
      [2_690_000, 1_166_000, 0],
      [2_690_100, 1_165_000, 0],
    ];
    const leg = legOf(map(row({}, loop), (share) => (share <= 0.5 ? 1000 + 2000 * share : 3000 - 2000 * share)));
    expect(leg).toMatchObject({ routeType: "round-trip", oneWay: false, accessPoints: [{ name: "Start" }] });
  });

  it("leaves the descent open when it only counts what goes down on the way up", () => {
    expect(legOf(map(row({ descent_altitude: 50 })))).toMatchObject({ ascentM: 1000, descentM: null });
  });

  it("leaves out what can't be placed, with the reason", () => {
    const part = (north: number): [number, number, number][] => [
      [2_690_000, north, 0],
      [2_690_000, north + 400, 0],
    ];
    expect(map(row({}, part(1_165_000), part(1_165_500)))).toEqual({ ok: false, reason: "line-with-gaps" });
    expect(map(row(), (share) => (share === 0 ? null : 1500))).toEqual({ ok: false, reason: "no-elevation" });
  });

  describe("with two starts for one summit", () => {
    // 1 km up from the south and 1 km from the north, both from 1000 to 2000 m.
    const starts = (rest: object) =>
      row(
        rest,
        [
          [2_690_000, 1_165_000, 0],
          [2_690_000, 1_166_000, 0],
        ],
        [
          [2_690_000, 1_166_000, 0],
          [2_690_000, 1_167_000, 0],
        ],
      );
    const over = (share: number) => 2000 - 1000 * Math.abs(2 * share - 1);

    it("goes back to the start it came from", () => {
      expect(legOf(map(starts({ name_de: "Von Ardez oder von Guarda" }), over))).toMatchObject({
        routeType: "round-trip",
        accessPoints: [{ elevationM: 1000 }],
        climbMethod: "stated",
      });
    });

    it("goes over the summit when its name says so", () => {
      expect(legOf(map(starts({ name_de: "Von Villeret nach Nods" }), over))).toMatchObject({
        routeType: "traverse",
        accessPoints: [{ elevationM: 1000 }, { elevationM: 1000 }],
      });
    });
  });

  it("takes ascent and descent from the line when the stated ones don't fit it", () => {
    expect(legOf(map(row({ ascent_altitude: 600 })))).toMatchObject({
      routeType: "round-trip",
      ascentM: 1000,
      descentM: 1000,
      climbMethod: "calculated",
    });
  });

  it("maps a descent, from the target down", () => {
    expect(legOf(map(row({ ascent_altitude: null })))).toMatchObject({
      routeType: "traverse",
      oneWay: true,
      accessPoints: [{ elevationM: 2000 }, { elevationM: 1000 }],
      ascentM: 0,
      descentM: 1000,
      climbMethod: "calculated",
    });
  });

  it("has a high point instead of a target the line doesn't reach", () => {
    expect(legOf(map(row({ target_altitude: 2500 })))).toMatchObject({
      points: [{ externalId: "ski-4775-high-1", name: "1", kind: "high-point", elevationM: 2000 }],
      highestPointM: 2000,
    });
  });

  it.each([
    ["Kesch-Hütte SAC", "hut"],
    ["Camona da Maighels CAS", "hut"],
    ["Fallerfurgga / Fuorcla da Faller", "pass"],
    ["Col des Martinets", "pass"],
    ["Schafberg (Jochpass)", "summit"],
    ["Colmet", "summit"],
  ])("reads from the name that %s is a %s", (name, kind) => {
    expect(legOf(map(row({ target_name: name })))?.points[0]?.kind).toBe(kind);
  });

  it("names the language of a title without a German one", () => {
    const names = { name: "De Gryon", name_de: null, name_fr: "De Gryon" };
    expect(legOf(map(row(names)))).toMatchObject({ title: "Crête du Moléson: De Gryon", lang: "fr" });
  });

  it("throws when the data's format changes", () => {
    expect(() => parseRoutes("ski", [row({ target_altitude: "2000" })])).toThrow();
    expect(() => parseRoutes("ski", [row({ url_sac_de: "https://example.org" })])).toThrow();
  });
});

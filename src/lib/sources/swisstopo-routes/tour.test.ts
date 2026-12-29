import { describe, expect, it } from "vitest";
import { lv95ToLonLat } from "../../geo";
import { lineBlob } from "../line-blob";
import moleson from "./fixtures/snowshoe-4775.json";
import { NamedPlaces } from "../../tours/named-places";
import { mapRoutes, parseRoutes, type SwisstopoRoute } from "./tour";

function mapRoute(route: SwisstopoRoute, elevations: (number | null)[], places: NamedPlaces, asOf: string) {
  const [result] = mapRoutes([route], elevations, places, asOf);
  if (!result) {
    throw new Error("No tour");
  }
  return result;
}

const HUT_PAGE = "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/2147000061/skitouren/2942";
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
function map(
  raw: object,
  profile: (share: number) => number | null = (share) => 1000 + 1000 * share,
  places = new NamedPlaces([]),
) {
  const [route] = parseRoutes("ski", [{ ...raw, difficulty_de: "WS+" }]);
  if (!route) {
    throw new Error("No route");
  }
  const count = route.parts.flat().length;
  return mapRoute(
    route,
    Array.from({ length: count }, (_, i) => profile(i / (count - 1))),
    places,
    AS_OF,
  );
}
const legOf = (result: ReturnType<typeof map>) => result.leg;

describe("mapRoute", () => {
  it("maps a snowshoe tour with its page in the SAC's route portal", () => {
    const [route] = parseRoutes("snowshoe", [fixture]);
    const result = route && mapRoute(route, moleson.elevations, new NamedPlaces([]), AS_OF);
    expect(result).toMatchObject({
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
        highestPointM: 1913,
        stated: { ascentMin: 210, descentMin: 150 },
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
    expect(up.accessPoints).toMatchObject([{ name: "Start", elevationM: 1000 }]);
    expect(down.accessPoints[0]?.position).toEqual(up.points[0]?.position);
    expect(down.points[0]?.position).toEqual(up.accessPoints[0]?.position);
    expect(down.line?.[0]?.elevationM).toBe(1000);
  });

  it("is a one-way traverse when it goes on past the target, with the target on the way", () => {
    const over = (share: number) => (share <= 0.5 ? 1000 + 2000 * share : 2000 - 2600 * (share - 0.5));
    const leg = legOf(map(row({ descent_altitude: 1300 }), over));
    expect(leg).toMatchObject({
      routeType: "traverse",
      oneWay: true,
      accessPoints: [{ name: "Start" }, { name: "Ende" }],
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

  it("ends at a hut, known by the SAC's number", () => {
    // Jungfraujoch to the Konkordiahütte: 740 m down the glacier, then 150 m up to the hut.
    const glacier = (share: number) => (share <= 0.8 ? 3450 - 925 * share : 2710 + 750 * (share - 0.8));
    const stated = { target_altitude: 2850, ascent_altitude: 150, descent_altitude: 740, url_sac_de: HUT_PAGE };
    expect(legOf(map(row(stated), glacier))).toMatchObject({
      routeType: "traverse",
      oneWay: true,
      accessPoints: [{ elevationM: 3450 }, { externalId: "ski-4775-target", elevationM: 2850 }],
      points: [{ kind: "hut" }],
      ascentM: 150,
      descentM: 740,
    });
  });

  it("has no end when the way down goes elsewhere and isn't drawn", () => {
    expect(legOf(map(row({ descent_altitude: 1700 })))).toMatchObject({
      routeType: "traverse",
      oneWay: true,
      accessPoints: [{ name: "Start", elevationM: 1000 }],
      waypointOrder: { externalIds: ["ski-4775-start", "ski-4775-target"] },
      ascentM: 1000,
      descentM: 1700,
    });
  });

  it("comes back over a target with as much up as down, unless its title names another end", () => {
    const over = (share: number) => 2000 - 1000 * Math.abs(2 * share - 1);
    expect(legOf(map(row(), over))).toMatchObject({ routeType: "round-trip" });
    const through = legOf(map(row({ name_de: "Von Schwarzsee nach Jaun" }), over));
    expect(through).toMatchObject({ routeType: "traverse", oneWay: false });
    expect(through.accessPoints).toHaveLength(2);
  });

  it("has only the target where the way can't be read: a gap in the line, or no elevations", () => {
    const part = (north: number): [number, number, number][] => [
      [2_690_000, north, 0],
      [2_690_000, north + 400, 0],
    ];
    const target = { points: [{ externalId: "ski-4775-target", elevationM: 2000 }], highestPointM: 2000 };
    const unknown = { ...target, routeType: "round-trip", accessPoints: [], line: null, waypointOrder: null };
    expect(legOf(map(row({}, part(1_165_000), part(1_165_500))))).toMatchObject(unknown);
    expect(legOf(map(row(), (share) => (share === 0 ? null : 2000)))).toMatchObject(unknown);
    // At its name on the map, not at the first place as high.
    const position = lv95ToLonLat([2_690_000, 1_165_900]);
    const places = new NamedPlaces([{ id: "1", kind: "pass", name: "Joch", position, elevationM: 1990 }]);
    const joch = row({ target_name: "Joch" }, part(1_165_000), part(1_165_500));
    const [point] = legOf(map(joch, () => 2000, places)).points;
    expect(point?.kind).toBe("pass");
    expect(point?.position.lat).toBeCloseTo(position.lat, 3);
  });

  it("ends at its target where it goes up to a hut one way, and starts there on the way down", () => {
    const hut = { url_sac_de: HUT_PAGE, ascent_altitude: 150, descent_altitude: 740, target_altitude: 1000 };
    const down = legOf(map(row(hut), (share) => 1590 - 590 * share));
    expect(down).toMatchObject({ routeType: "traverse", oneWay: true, ascentM: 150, descentM: 740 });
    expect(down.accessPoints.map((end) => end.externalId)).toEqual(["ski-4775-start", "ski-4775-target"]);
    expect(down.waypointOrder?.externalIds).toEqual(["ski-4775-start", "ski-4775-target"]);
    const from = legOf(map(row({ ascent_altitude: null })));
    expect(from.accessPoints[0]?.externalId).toBe("ski-4775-target");
  });

  it("starts at a lift next to the hut, of which only the last meters are drawn: Brunnihütte from the lift", () => {
    const fromLift: [number, number, number][] = [
      [2_690_000, 1_165_000, 0],
      [2_690_000, 1_165_260, 0],
    ];
    const stated = { url_sac_de: HUT_PAGE, ascent_altitude: 10, descent_altitude: 860, target_altitude: 1860 };
    const leg = legOf(map(row(stated, fromLift), (share) => 1855 + 5 * share));
    expect(leg.accessPoints.map((end) => end.externalId)).toEqual(["ski-4775-start", "ski-4775-target"]);
    expect(leg).toMatchObject({ routeType: "traverse", oneWay: true, ascentM: 10, descentM: 860 });
  });

  it("goes back to one of two starts for a summit", () => {
    // 1 km up from the south and 1 km from the north, both from 1000 to 2000 m.
    const starts = row(
      { name_de: "Von Villeret" },
      [
        [2_690_000, 1_165_000, 0],
        [2_690_000, 1_166_000, 0],
      ],
      [
        [2_690_000, 1_166_000, 0],
        [2_690_000, 1_167_000, 0],
      ],
    );
    expect(legOf(map(starts, (share) => 2000 - 1000 * Math.abs(2 * share - 1)))).toMatchObject({
      routeType: "round-trip",
      accessPoints: [{ elevationM: 1000 }],
    });
  });

  it("keeps the stated values when they don't fit the line, and leaves open what isn't stated", () => {
    expect(legOf(map(row({ ascent_altitude: 600, descent_altitude: null })))).toMatchObject({
      routeType: "round-trip",
      ascentM: 600,
      descentM: null,
    });
  });

  it("maps a descent, from the target down", () => {
    expect(legOf(map(row({ ascent_altitude: null })))).toMatchObject({
      routeType: "traverse",
      oneWay: true,
      accessPoints: [{ elevationM: 2000 }, { elevationM: 1000 }],
      ascentM: null,
      descentM: 1000,
    });
  });

  it("has the highest place instead of a target the line doesn't reach", () => {
    expect(legOf(map(row({ target_altitude: 2500 })))).toMatchObject({
      points: [{ kind: "top", elevationM: 2000 }],
      highestPointM: 2000,
    });
  });

  it("tells a pass from a summit by the place there, never by the target's name", () => {
    const kindAt = (kind: "pass" | "summit", name: string) => {
      const place = { id: "1", kind, name, position: lv95ToLonLat([2_690_050, 1_166_000]), elevationM: 2010 };
      const leg = legOf(map(row({ target_name: "Col Test" }), undefined, new NamedPlaces([place])));
      return leg.points[0]?.kind;
    };
    expect(kindAt("pass", "Lücke")).toBe("pass");
    expect(kindAt("summit", "Gipfel")).toBe("summit");
    expect(legOf(map(row({ target_name: "Col Test" }))).points[0]?.kind).toBe("summit");
  });

  /** A place `north` meters up the 1 km line of `row`. */
  const official = (name: string, kind: "hut" | "summit" | "pass" | "place", north: number, elevationM: number) =>
    new NamedPlaces([{ id: name, name, kind, position: lv95ToLonLat([2_690_000, 1_165_000 + north]), elevationM }]);

  it("ends at the hut's official place, not where the line starts as high: Cabane de Chanrion from Arolla", () => {
    // Up 500 m from 1995 m and down to the hut, 50 m lower in the elevation model than it is.
    const over = (share: number) => (share <= 0.5 ? 1995 + 1000 * share : 2495 - 1100 * (share - 0.5));
    const stated = {
      target_name: "Cabane de Chanrion CAS",
      target_altitude: 1995,
      ascent_altitude: 500,
      descent_altitude: 510,
      url_sac_de: HUT_PAGE,
    };
    const leg = legOf(map(row(stated), over, official("Cabane de Chanrion", "hut", 1000, 1995)));
    expect(leg.accessPoints).toMatchObject([{ elevationM: 1995 }, { externalId: "ski-4775-target" }]);
    const target = leg.points.find(({ externalId }) => externalId === "ski-4775-target");
    expect(target?.position.lat).toBeCloseTo(lv95ToLonLat([2_690_000, 1_166_000]).lat, 4);
  });

  it("has a summit where its official place is, though the line passes a higher one", () => {
    const over = (share: number) => (share <= 0.8 ? 1000 + 1250 * share : 2000 - 4000 * (share - 0.8));
    const stated = { target_name: "Etscherzapfen (GL)", target_altitude: 1950, descent_altitude: 800 };
    // Without its place it would be at the highest one, 800 m up the line.
    expect(legOf(map(row(stated), over)).points[0]?.position.lat).toBeCloseTo(
      lv95ToLonLat([2_690_000, 1_165_800]).lat,
      4,
    );
    const leg = legOf(map(row(stated), over, official("Etscherzapfen", "summit", 300, 1940)));
    expect(leg.points[0]?.position.lat).toBeCloseTo(lv95ToLonLat([2_690_000, 1_165_300]).lat, 4);
  });

  it("names its target as swisstopo does, as the other sources' tours there, but keeps the SAC's title", () => {
    const stated = row({ target_name: "Gehrihore / Gehrihorn", target_altitude: 2000 });
    const leg = legOf(map(stated, undefined, official("Gehrihore", "summit", 1000, 2000)));
    expect(leg.points[0]?.name).toBe("Gehrihore");
    expect(leg.title).toMatch(/^Gehrihore \/ Gehrihorn: /);
    // Where swisstopo has no such place, the SAC's name stays.
    expect(legOf(map(stated)).points[0]?.name).toBe("Gehrihore / Gehrihorn");
  });

  it("reaches a target the elevation model shows too low, by its official place", () => {
    const low = (share: number) => 800 + 1000 * share;
    const places = official(moleson.row.target_name, "summit", 1000, 2000);
    expect(legOf(map(row(), low, places)).points).toMatchObject([{ externalId: "ski-4775-target", elevationM: 2000 }]);
  });

  it("starts a loop drawn from its summit at the place its title names: the Eggenmanndli from Brüsti", () => {
    const loop: [number, number, number][] = [
      [2_690_000, 1_166_000, 0],
      [2_690_000, 1_165_000, 0],
      [2_690_100, 1_166_000, 0],
    ];
    const profile = (share: number) => 2000 - 2000 * Math.min(share, 1 - share);
    const brusti = row({ name_de: "Vom Brüsti" }, loop);
    const leg = legOf(map(brusti, profile, official("Brüsti", "place", 0, 1000)));
    expect(leg).toMatchObject({
      routeType: "round-trip",
      accessPoints: [{ externalId: "ski-4775-start", name: "Brüsti" }],
      waypointOrder: { externalIds: ["ski-4775-start", "ski-4775-target"] },
    });
    expect(leg.line?.[0]?.elevationM).toBeCloseTo(1000, -2);
    // Without a place of that name, where it starts isn't known.
    expect(legOf(map(brusti, profile))).toMatchObject({ routeType: "round-trip", accessPoints: [] });
  });

  it("starts where its title says when the line begins higher up: Piz Zadrell from Vereina", () => {
    const upper = (share: number) => 1500 + 500 * share;
    const vereina = row({ name_de: "Von Vereina über den Westgrat" });
    const leg = legOf(map(vereina, upper, official("Vereina", "place", -2000, 1000)));
    expect(leg).toMatchObject({
      routeType: "round-trip",
      accessPoints: [{ name: "Vereina", elevationM: 1000 }],
      waypointOrder: { externalIds: ["ski-4775-start", "ski-4775-target"] },
    });
    // Its village in the valley, with a lift to where the line begins, is too low for the stated ascent.
    const lift = row({ name_de: "Von Vereina (Skigebiet)", ascent_altitude: 500, descent_altitude: 500 });
    expect(legOf(map(lift, upper, official("Vereina", "place", -2000, 1000))).accessPoints).toMatchObject([
      { name: "Start", elevationM: 1500 },
    ]);
  });

  it("goes the way its title says, against the stated values: the Chrüz from St. Antönien to Stels", () => {
    const over = (share: number) => (share <= 0.5 ? 1200 + 1600 * share : 2000 - 1200 * (share - 0.5));
    const stated = { ascent_altitude: 800, descent_altitude: 700 };
    const [stels, antoenien] = [official("Stels", "place", 0, 1200), official("St. Antönien", "place", 1000, 1400)];
    expect(legOf(map(row({ ...stated, name_de: "Von Stels" }), over, stels)).line?.[0]?.elevationM).toBe(1200);
    const leg = legOf(map(row({ ...stated, name_de: "Von St. Antönien nach Stels" }), over, antoenien));
    expect(leg.line?.[0]?.elevationM).toBe(1400);
    expect(leg.accessPoints).toMatchObject([{ name: "St. Antönien" }, { elevationM: 1200 }]);
  });

  it("goes in the direction that ends as much higher or lower as stated: the Eggerhorn from Binn", () => {
    const over = (share: number) => (share <= 0.5 ? 1296 + 2414 * share : 2503 - 2206 * (share - 0.5));
    const stated = { target_altitude: 2503, ascent_altitude: 1100, descent_altitude: 1200 };
    expect(legOf(map(row(stated), over)).accessPoints).toMatchObject([{ elevationM: 1400 }, { elevationM: 1296 }]);
  });

  it("starts at a target the line only goes down from, as far as stated: the Matterhorn Glacier Trail", () => {
    const stated = { name_de: "Glacier Trail", target_altitude: 2922, ascent_altitude: 200, descent_altitude: 540 };
    const tour = legOf(map(row(stated), (share) => 2586 + 336 * share));
    expect(tour.accessPoints).toMatchObject([{ elevationM: 2922 }, { elevationM: 2586 }]);
  });

  it("has the target at the end of a line that is about as high, not on the way there: the Lacs de Fenêtre", () => {
    // From 2469 m over 2720 m to the target.
    const over = (share: number) => (share <= 0.5 ? 2469 + 502 * share : 2720 - 526 * (share - 0.5));
    const stated = { name_de: "Von der Passhöhe", target_altitude: 2459, ascent_altitude: 660, descent_altitude: 660 };
    const tour = legOf(map(row(stated), over));
    const target = tour.points.find(({ externalId }) => externalId.endsWith("-target"));
    expect(target?.position).toEqual(lv95ToLonLat([2_690_000, 1_166_000]));
    expect(tour.accessPoints).toMatchObject([{ elevationM: 2469 }]);
  });

  it("has the target where another route to it shows it", () => {
    const routes = parseRoutes("ski", [
      // Ends at the summit; the other one passes its elevation 600 m before a higher place.
      { ...row(), difficulty_de: "WS+" },
      { ...row({ sacid: 1 }), difficulty_de: "WS+" },
    ]);
    const counts = routes.map(({ parts }) => parts.flat().length);
    const profiles = [(share: number) => 990 + 1000 * share, (share: number) => 1000 + 2500 * share];
    const elevations = profiles.flatMap((profile, i) =>
      Array.from({ length: counts[i] ?? 0 }, (_, at) => profile(at / ((counts[i] ?? 0) - 1))),
    );
    const [first, second] = mapRoutes(routes, elevations, new NamedPlaces([]), AS_OF);
    const targetOf = (tour: typeof first) => tour?.leg.points.find(({ externalId }) => externalId.endsWith("-target"));
    expect(targetOf(second)?.position).toEqual(targetOf(first)?.position);
  });

  it("names the start after the stop there", () => {
    const stop = {
      id: "1",
      kind: "stop",
      name: "Dorf, Post",
      position: lv95ToLonLat([2_690_100, 1_165_000]),
      elevationM: 1000,
    } as const;
    expect(legOf(map(row(), undefined, new NamedPlaces([stop]))).accessPoints[0]?.name).toBe("Dorf, Post");
  });

  it("names the language of a title without a German one", () => {
    const names = { name: "De Gryon", name_de: null, name_fr: "De Gryon" };
    expect(legOf(map(row(names)))).toMatchObject({ title: "Crête du Moléson: De Gryon", lang: "fr" });
  });

  it("has the route's titles in the SAC's other languages", () => {
    const names = { name_de: "Von Gryon", name_fr: "De Gryon", name_it: null, name_en: "From Gryon" };
    expect(legOf(map(row(names)))).toMatchObject({
      title: "Crête du Moléson: Von Gryon",
      titles: { fr: "Crête du Moléson: De Gryon", en: "Crête du Moléson: From Gryon" },
    });
    expect(legOf(map(row({ name_fr: null }))).titles).toBeNull();
  });

  it("throws when the data's format changes", () => {
    expect(() => parseRoutes("ski", [row({ target_altitude: "2000" })])).toThrow();
    expect(() => parseRoutes("ski", [row({ url_sac_de: "https://example.org" })])).toThrow();
  });
});

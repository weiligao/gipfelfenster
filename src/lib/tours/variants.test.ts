import { expect, it } from "vitest";
import type { Tour } from "./loaded";
import type { TourSource } from "./sources";
import { areVariants, shownTarget, toursWithVariants } from "./variants";

let id = 0;
const place = (
  name: string,
  elevationM: number | null,
  north = 0,
  kind: Tour["points"][number]["kind"] = "summit",
) => ({
  id: ++id,
  kind,
  name,
  elevationM,
  position: { lon: 8, lat: 46.5 + north / 111.2 },
  forecastPage: null,
});
const tour = (
  title: string,
  points: Tour["points"],
  { source = "camptocamp", ...rest }: Partial<Tour> & { source?: TourSource } = {},
): Tour => ({
  id: ++id,
  activity: "skitouring",
  title,
  lang: "de",
  titles: null,
  sources: [{ source, url: `https://example.org/${id}`, fetchedAt: "2026-12-14T03:00:00.000Z" }],
  alsoAt: [],
  variants: [],
  approachUrl: null,
  routeType: "round-trip",
  oneWay: false,
  grade: null,
  ascentM: null,
  descentM: null,
  highestPointM: null,
  climbFrom: null,
  aspects: [],
  waypointOrder: null,
  accessPoints: [],
  points,
  hasLine: false,
  ...rest,
});
const both = (a: Tour, b: Tour) => [areVariants(a, b), areVariants(b, a)];

it("links tours of any source to the same target, by its place rather than its name", () => {
  const sac = tour("Gross Chärpf: Von Kies", [place("Gross Chärpf", 2794)], { source: "swisstopo" });
  expect(both(sac, tour("Kärpf: Depuis Elm", [place("Kärpf", 2792, 0.1)]))).toEqual([true, true]);
  // Without an elevation the place decides.
  expect(both(sac, tour("Kärpf: Depuis Elm", [place("Kärpf", null)]))).toEqual([true, true]);
  expect(both(sac, tour("Nachbar: Von Kies", [place("Nachbar", 2794, 0.2)]))).toEqual([false, false]);
  expect(both(sac, tour("Vorgipfel: Von Kies", [place("Vorgipfel", 2770)]))).toEqual([false, false]);
  expect(areVariants(sac, sac)).toBe(false);
});

it("takes the target its title names, though the way crosses a higher pass", () => {
  const pass = place("Hoher Pass", 3000, 5, "pass");
  const hut = place("Hütte SAC", 2500, 0, "hut");
  const over = tour("Hütte SAC: Über den Pass", [pass, hut]);
  expect(areVariants(over, tour("Hütte SAC: Aus dem Tal", [hut]))).toBe(true);
  expect(areVariants(over, tour("Hoher Pass: Aus dem Tal", [pass]))).toBe(false);
  // It names none of its waypoints: the highest one.
  expect(areVariants(tour("Rundtour", [pass, hut]), tour("Hoher Pass: Aus dem Tal", [pass]))).toBe(true);
});

it("keeps a descent apart from the ways up, but not from another descent", () => {
  const summit = place("Gipfel", 2500);
  const from = (title: string, start: Tour["points"][number]) =>
    tour(title, [summit], {
      routeType: "traverse",
      accessPoints: [{ ...start, stops: [], stopIsThere: false, remote: null }],
    });
  const up = from("Gipfel: Von Dorf", place("Dorf", 1200, -5, "stop"));
  const down = from("Gipfel: Abfahrt nach Dorf", summit);
  expect(both(up, down)).toEqual([false, false]);
  expect(both(down, from("Gipfel: Abfahrt nach Kies", summit))).toEqual([true, true]);
  expect([...toursWithVariants([up, down], "skitouring")]).toEqual([]);
});

it("keeps other activities and signposted routes apart", () => {
  const summit = [place("Gipfel", 2500)];
  const pair = (rest: Parameters<typeof tour>[2], other = rest) =>
    areVariants(tour("Gipfel: A", summit, rest), tour("Gipfel: B", summit, other));
  expect(pair({ activity: "mountaineering" })).toBe(true);
  expect(pair({}, { activity: "snowshoeing" })).toBe(false);
  expect(pair({ activity: "hiking" }, { activity: "hiking", source: "wanderland" })).toBe(false);
  expect(pair({ activity: "hiking" })).toBe(true);
});

it("links climbs at the same crag or icefall, of one kind of climbing", () => {
  const at = (activity: Tour["activity"], kind: "crag" | "waterfall") =>
    tour("Sektor: Route", [place("Wand", 1200, 0, kind)], { activity });
  expect(areVariants(at("rock_climbing", "crag"), at("rock_climbing", "crag"))).toBe(true);
  expect(areVariants(at("ice_climbing", "waterfall"), at("ice_climbing", "waterfall"))).toBe(true);
  expect(areVariants(at("rock_climbing", "crag"), at("ice_climbing", "waterfall"))).toBe(false);
  // Only climbs lead to one.
  expect(areVariants(at("hiking", "waterfall"), at("hiking", "waterfall"))).toBe(false);
});

it("gives a signposted route the summit, pass or hut its title names, but not a stage", () => {
  const berra = tour("La Berra: Depuis Charmey", [place("La Berra", 1719)], { activity: "hiking" });
  const signposted = (title: string, points = [place("La Berra", 1719)]) =>
    areVariants(tour(title, points, { activity: "hiking", source: "wanderland" }), berra);
  expect(signposted("La Berra par la Valsainte")).toBe(true);
  expect(signposted("Tour de La-Berra")).toBe(true);
  expect(signposted("Sentier de la Valsainte")).toBe(false);
  expect(signposted("La Berrasse")).toBe(false);
  expect(signposted("Voralpenweg, Etappe 2: La Berra – Charmey")).toBe(false);
  // A stop of that name isn't a target.
  expect(signposted("La Berra par la Valsainte", [place("La Berra", 1719, 0, "stop")])).toBe(false);
});

it("finds the tours that have variants, the same as one by one", () => {
  // A row of summits 0.1 km apart, one without elevation, a lone one, and a pair linked by its line.
  const tours = [
    ...[0, 0.1, 0.2, 5, 5.14, 9].map((north) =>
      tour("Gipfel: Weg", [place("Gipfel", north === 0.1 ? null : 2500, north)]),
    ),
    tour("Höhenweg", [], { id: 9001, variants: [9002] }),
    tour("Höhenweg 2", [], { id: 9002, variants: [9001] }),
    tour("Gipfel: Weg", [place("Gipfel", 2500, 9)], { activity: "hiking" }),
  ];
  const oneByOne = tours.filter(
    (each) => each.activity === "skitouring" && tours.some((other) => areVariants(each, other)),
  );
  expect(oneByOne).toHaveLength(7);
  expect([...toursWithVariants(tours, "skitouring")].sort()).toEqual(oneByOne.map((each) => each.id).sort());
});

it("shows a stage's end as its target, and none for a loop from place to place", () => {
  const end = (name: string) => ({ ...place(name, 480), stops: [], stopIsThere: false, remote: null });
  const pass = place("Risetenpass", 2189, 0, "pass");
  const ends = [end("Weisstannen"), end("Elm")];
  const stage = tour("Via Alpina, Etappe 3: Weisstannen – Elm", [pass], {
    source: "wanderland",
    routeType: "traverse",
    accessPoints: ends,
  });
  expect(shownTarget(stage)?.name).toBe("Elm");
  expect(shownTarget({ ...stage, accessPoints: [end("Weisstannen"), end("Matt"), end("Elm")] })?.name).toBe("Elm");
  expect(shownTarget({ ...stage, routeType: "round-trip" })).toBeNull();
  expect(shownTarget({ ...stage, sources: tour("", []).sources })?.name).toBe("Risetenpass");
});

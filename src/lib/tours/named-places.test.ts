import { describe, expect, it } from "vitest";
import type { LinePoint } from "./line";
import {
  gainsHut,
  NamedPlaces,
  namedEnd,
  namedTarget,
  officialPoint,
  targetKind,
  waypointsAlong,
  type NamedPlace,
} from "./named-places";

/** A place `x` km east and `y` km north of a point near Andermatt. */
const at = (x: number, y = 0) => ({
  lon: 8.6 + x / (111.2 * Math.cos((46.6 * Math.PI) / 180)),
  lat: 46.6 + y / 111.2,
});
const place = (kind: NamedPlace["kind"], name: string, x: number, y: number, elevationM: number): NamedPlace => ({
  id: name,
  kind,
  name,
  position: at(x, y),
  elevationM,
});
/** 10 km to the east, over a top of 2000 m halfway. */
const line: LinePoint[] = [
  { ...at(0), elevationM: 1000 },
  { ...at(5), elevationM: 2000 },
  { ...at(10), elevationM: 1000 },
];
const ends = [
  { name: "Start", position: at(0), elevationM: 1000 },
  { name: "Ziel", position: at(10), elevationM: 1000 },
];
const waypoints = (...places: NamedPlace[]) =>
  waypointsAlong(line, ends, new NamedPlaces(places)).map(({ point }) => [point.kind, point.name, point.elevationM]);
const names = (...places: NamedPlace[]) => waypoints(...places).map(([, name]) => name);
const summit = place("summit", "Gipfel", 5, 0.05, 2010);
/** The Ofenpass, officially in Romansh, `x` km east. */
const fuorn = (x: number, elevationM: number): NamedPlace => ({
  ...place("pass", "Pass dal Fuorn", x, 0, elevationM),
  otherNames: ["Ofenpass", "Passo del Forno"],
});

describe("waypointsAlong", () => {
  it("has the summits, passes, huts and lift stations on the line, in its order, as swisstopo gives them", () => {
    expect(
      waypoints(
        place("lift", "Bergstation", 8, 0.05, 1410),
        summit,
        place("hut", "Hütte", 3.5, 0.09, 1700),
        place("pass", "Pass", 2, 0.03, 1400),
      ),
    ).toEqual([
      ["pass", "Pass", 1400],
      ["hut", "Hütte", 1700],
      ["summit", "Gipfel", 2010],
      ["lift", "Bergstation", 1410],
    ]);
  });

  it("leaves out what is next to the line, or a peak above it", () => {
    expect(names(summit, place("hut", "Abseits", 3, 0.15, 1600), place("summit", "Darüber", 3, 0.05, 1700))).toEqual([
      "Gipfel",
    ]);
  });

  it("has one waypoint where a pass and a hut lie together, or at the start", () => {
    expect(
      names(
        summit,
        place("hut", "Passwirt", 2, 0, 1400),
        place("pass", "Pass", 2.1, 0, 1420),
        place("hut", "Startwirt", 0.1, 0, 1000),
      ),
    ).toEqual(["Pass", "Gipfel"]);
  });

  it("has a place once that is in the data twice", () => {
    const twice = (x: number, elevationM: number) =>
      names(summit, place("pass", "Pass", 2, 0, 1400), { ...place("pass", "Pass", x, 0, elevationM), id: "2" });
    expect(twice(2.5, 1500)).toEqual(["Pass", "Gipfel"]);
    expect(twice(3.5, 1700)).toEqual(["Pass", "Pass", "Gipfel"]);
  });

  it("knows a pass by each of its names, and gives it the official one, which all tours share", () => {
    expect(names(summit, fuorn(2, 1400))).toEqual(["Pass dal Fuorn", "Gipfel"]);
    const known = [{ name: "Ofenpass", position: at(2.5), elevationM: 1500 }];
    expect(
      waypointsAlong(line, known, new NamedPlaces([summit, fuorn(2, 1400)])).map(({ point }) => point.name),
    ).toEqual(["Gipfel"]);
  });

  it("keeps a place next to the source's own waypoint, unless it is most likely that one", () => {
    const passed = new NamedPlaces([summit, place("hut", "Restaurant Gimmelen", 2, 0, 1400)]);
    const next = (name: string, x: number) =>
      waypointsAlong(line, ends, passed, [{ name, position: at(x), elevationM: 1400 }]).map(({ point }) => point.name);
    expect(next("Bisse de Trient", 2.14)).toEqual(["Restaurant Gimmelen", "Gipfel"]);
    expect(next("Bisse de Trient", 2.04)).toEqual(["Gipfel"]);
    expect(next("Gimmelen", 2.14)).toEqual(["Gipfel"]);
  });

  it("has the highest place where nothing named is about as high, with a local name if there is one", () => {
    expect(waypoints()).toEqual([["top", "", 2000]]);
    expect(waypoints(place("place", "Tegia Culm", 5, 0.15, 1900))).toEqual([["top", "Tegia Culm", 2000]]);
    // 80 m below it is close enough.
    expect(names(place("pass", "Pass", 4.6, 0, 1920))).toEqual(["Pass"]);
    expect(names(place("pass", "Pass", 4, 0, 1800))).toEqual(["Pass", ""]);
  });

  it("has no highest place beside a summit there, however high the line says it is: the Piz Lunghin", () => {
    const own = (kind: "summit" | "hut") => [{ kind, name: "Piz Lunghin", position: at(5, 0.05), elevationM: 1800 }];
    const along = (kind: "summit" | "hut") => waypointsAlong(line, ends, new NamedPlaces([]), own(kind));
    expect(along("summit")).toEqual([]);
    expect(along("hut")).toHaveLength(1);
  });

  it("fills gaps of more than 3 km with a stop, else a local name, and nothing else with them", () => {
    const long: LinePoint[] = [
      { ...at(0), elevationM: 1000 },
      { ...at(10), elevationM: 1000 },
    ];
    const along = (...places: NamedPlace[]) =>
      waypointsAlong(long, ends, new NamedPlaces(places)).map(({ point }) => point.name);
    const stop = place("stop", "Halt", 4.2, 0, 1000);
    const flur = place("place", "Flur", 5, 0, 1000);
    expect(along(stop, flur)).toEqual(["Halt"]);
    expect(along(flur)).toEqual(["Flur"]);
    expect(along()).toEqual([]);
    expect(along(place("hut", "Hütte", 5, 0, 1000), stop, flur)).toEqual(["Hütte"]);
  });
});

describe("a hut abroad, which isn't swisstopo's", () => {
  const abroad = (x: number, y: number, elevationM: number): NamedPlace => ({
    ...place("hut", "Rifugio Aosta", x, y, elevationM),
    isUnofficial: true,
  });
  const end = { externalId: "1", name: "Start", elevationM: 1500, position: at(0) };

  it("is a waypoint of a line that passes it, not of one 150 m away", () => {
    expect(names(summit, abroad(3.5, 0.09, 1700))).toEqual(["Rifugio Aosta", "Gipfel"]);
    expect(names(summit, abroad(3.5, 0.15, 1700))).toEqual(["Gipfel"]);
  });

  it("isn't listed next to the source's own", () => {
    const own = { kind: "hut" as const, name: "Refuge d'Aoste", position: at(3.5, 0.06), elevationM: 1700 };
    const listed = waypointsAlong(line, ends, new NamedPlaces([summit, abroad(3.5, 0.03, 1700)]), [own]);
    expect(listed.map(({ point }) => point.name)).toEqual(["Gipfel"]);
  });

  it("leaves a source's own hut as it is", () => {
    const own = { externalId: "1", kind: "hut" as const, name: "Aosta", elevationM: 1500, position: at(0) };
    expect(officialPoint(own, new NamedPlaces([abroad(0.01, 0, 1500)]))).toBeNull();
  });

  it("names an end only where the source doesn't", () => {
    const places = new NamedPlaces([abroad(0.02, 0, 1500)]);
    expect(namedEnd(end, places)).toMatchObject({ name: "Rifugio Aosta", placeKind: "hut" });
    expect(namedEnd({ ...end, name: "Rifugio Aosta CAI" }, places)).toMatchObject({
      name: "Rifugio Aosta CAI",
      placeKind: "hut",
    });
  });

  it("counts for a tour that has it as a waypoint or an end, not for a source's own hut", () => {
    const places = new NamedPlaces([abroad(3.5, 0.02, 1700), place("hut", "Hütte", 8, 0, 1400)]);
    const points = waypointsAlong(line, ends, places).map(({ point }) => point);
    const only = (name: string) => ({ accessPoints: [], points: points.filter((point) => point.name === name) });
    expect(gainsHut(only("Rifugio Aosta"), places)).toBe(true);
    expect(gainsHut(only("Hütte"), places)).toBe(false);
    const own = points.map((point) => ({ ...point, externalId: "123" }));
    expect(gainsHut({ accessPoints: [], points: own }, places)).toBe(false);
    const atHut = namedEnd({ ...end, position: at(3.5), elevationM: 1700 }, places);
    expect(gainsHut({ accessPoints: [atHut], points: [] }, places)).toBe(true);
    expect(gainsHut({ accessPoints: [{ ...atHut, placeKind: undefined }], points: [] }, places)).toBe(false);
  });
});

describe("officialPoint", () => {
  const nameFor = (name: string, kind: "summit" | "pass" | "hut" | "crag", ...places: NamedPlace[]) =>
    officialPoint({ externalId: "1", kind, name, elevationM: 2000, position: at(0) }, new NamedPlaces(places))?.name;

  it("takes the place with the name, however spelled, before a nearer one", () => {
    const [col, other] = [place("pass", "Grimselpass", 0.15, 0, 2000), place("pass", "Joch", 0.02, 0, 2000)];
    expect(nameFor("Grimsel Pass", "pass", other, col)).toBe("Grimselpass");
    expect(nameFor("Rothorn", "summit", place("summit", "Rothore", 0.15, 0, 2000))).toBe("Rothore");
    expect(nameFor("Cabane des Dix", "hut", place("hut", "Cabane des Dix CAS", 0.1, 0, 2000))).toBe(
      "Cabane des Dix CAS",
    );
  });

  it("finds a pass by another of its names, and gives it the official one, which all tours share", () => {
    expect(nameFor("Ofenpass", "pass", place("pass", "Joch", 0.06, 0, 2000), fuorn(0.15, 2000))).toBe("Pass dal Fuorn");
  });

  it("takes another name only at the same spot: farther away it is a neighbor", () => {
    const neighbor = (x: number) => place("summit", "Salbitschijen", x, 0, 2010);
    expect(nameFor("Zwillingsturm", "summit", neighbor(0.04))).toBe("Salbitschijen");
    expect(nameFor("Zwillingsturm", "summit", neighbor(0.084))).toBeUndefined();
  });

  it("finds a misplaced summit by its name and elevation, not the neighbor there: the Grossi Nadla", () => {
    const neighbor = place("summit", "Chlyni Nadla", 0.03, 0, 1990);
    expect(nameFor("Grossi Nadla", "summit", neighbor, place("summit", "Grossi Nadla", 0.3, 0, 2000))).toBe(
      "Grossi Nadla",
    );
    expect(nameFor("Grossi Nadla", "summit", place("summit", "Grossi Nadla", 0.3, 0, 2040))).toBeUndefined();
    expect(nameFor("Grossi Nadla", "summit", place("summit", "Grossi Nadla", 0.6, 0, 2000))).toBeUndefined();
  });

  it("takes any kind for a place that is none of them, if it is as high: Stoos is the lift station", () => {
    const stoos = place("lift", "Stoos Bergstation", 0.08, 0, 1284);
    const point = (name: string, elevationM: number) =>
      officialPoint({ externalId: "1", kind: "place", name, position: at(0), elevationM }, new NamedPlaces([stoos]));
    expect(point("Stoos", 1270)?.name).toBe("Stoos Bergstation");
    expect(point("Stoos", 1100)).toBeNull();
    expect(point("Bisse de Gadu", 1270)).toBeNull();
  });

  it("never takes another kind of place", () => {
    expect(nameFor("Hütte", "hut", place("stop", "Hütte", 0, 0, 2000))).toBeUndefined();
    expect(nameFor("Fels", "crag", place("summit", "Fels", 0, 0, 2000))).toBeUndefined();
  });
});

describe("namedTarget", () => {
  const places = new NamedPlaces([fuorn(0, 2148)]);
  const nameOfTarget = (name: string) => namedTarget({ name, elevationM: 2149 }, [at(0)], places)?.name;

  it("finds a place by each of its names, under the one the source uses", () => {
    expect(nameOfTarget("Ofenpass")).toBe("Ofenpass");
    expect(nameOfTarget("Pass dal Fuorn / Ofenpass")).toBe("Pass dal Fuorn");
    expect(nameOfTarget("Flüelapass")).toBeUndefined();
  });
});

describe("targetKind", () => {
  const target = { name: "Hohtürli / Dündepass", position: at(0), elevationM: 2700 };
  const kindOf = (...places: NamedPlace[]) => targetKind(target, new NamedPlaces(places));

  it("is that of the place with its name, before a nearer one", () => {
    expect(kindOf(place("pass", "Hohtürli", 0.4, 0, 2778), place("summit", "Gipfel", 0.01, 0, 2700))).toBe("pass");
  });

  it("is that of the nearest place as high, else a summit", () => {
    expect(kindOf(place("pass", "Joch", 0.09, 0, 2690))).toBe("pass");
    expect(kindOf(place("pass", "Joch", 0.15, 0, 2690))).toBe("summit");
    expect(kindOf(place("pass", "Joch", 0.09, 0, 2650))).toBe("summit");
  });

  it("knows the place by each of its names", () => {
    expect(targetKind({ ...target, name: "Ofenpass" }, new NamedPlaces([fuorn(0.4, 2778)]))).toBe("pass");
  });
});

describe("namedEnd", () => {
  const end = { externalId: "1-start", name: "Start", elevationM: 1500, position: at(0) };
  const nameOf = (...places: NamedPlace[]) => namedEnd(end, new NamedPlaces(places)).name;

  it("without a source's name, takes a hut before a summit or pass, and those before a stop", () => {
    const [hut, pass, stop] = [
      place("hut", "Hütte", 0.09, 0, 1500),
      place("pass", "Pass", 0.05, 0, 1510),
      place("stop", "Halt", 0.01, 0, 1500),
    ];
    expect(nameOf(stop, pass, hut)).toBe("Hütte");
    expect(nameOf(stop, pass)).toBe("Pass");
    expect(nameOf(stop)).toBe("Halt");
  });

  it("keeps the source's name for a place that has it", () => {
    const [inn, pass] = [
      place("hut", "Gasthaus Piz Calmot", 0.02, 0, 1500),
      place("pass", "Oberalppass", 0.09, 0, 1500),
    ];
    expect(namedEnd({ ...end, name: "Oberalppass" }, new NamedPlaces([inn, pass])).name).toBe("Oberalppass");
  });

  it("keeps the source's name where swisstopo only has an inn, a summit or a local name of another place there", () => {
    const named = (name: string, ...places: NamedPlace[]) => namedEnd({ ...end, name }, new NamedPlaces(places)).name;
    expect(named("Arosa", place("place", "Zentrum", 0.01, 0, 1500))).toBe("Arosa");
    expect(named("Klein Matterhorn", place("hut", "Restaurant Glacier Paradise", 0.01, 0, 1500))).toBe(
      "Klein Matterhorn",
    );
    expect(named("Sils Maria", place("summit", "Muot Marias", 0.01, 0, 1500))).toBe("Sils Maria");
  });

  it("tells what is there also under the source's name: only a stop near a hut serves it", () => {
    const inn = new NamedPlaces([place("hut", "Restaurant Glacier Paradise", 0.01, 0, 1500)]);
    expect(namedEnd({ ...end, name: "Klein Matterhorn" }, inn)).toMatchObject({
      name: "Klein Matterhorn",
      placeKind: "hut",
    });
  });

  it("has swisstopo's name for a pass, stop or lift there, and for a hut spelled otherwise", () => {
    const named = (name: string, ...places: NamedPlace[]) => namedEnd({ ...end, name }, new NamedPlaces(places)).name;
    const inn = place("hut", "Passhotel", 0.01, 0, 1500);
    expect(named("Buffalora", inn, place("pass", "Joch", 0.05, 0, 1500))).toBe("Joch");
    expect(named("Schwendi", inn, place("stop", "Nessental, Triftbahn", 0.1, 0, 1500))).toBe("Nessental, Triftbahn");
    expect(named("Cab. de Brunet", place("hut", "Cabane Brunet", 0.05, 0, 1500))).toBe("Cabane Brunet");
  });

  it("keeps the source's name for a pass that has several, else takes the official one", () => {
    const named = (name: string) => namedEnd({ ...end, name }, new NamedPlaces([fuorn(0.05, 1500)])).name;
    expect(named("Ofenpass")).toBe("Ofenpass");
    expect(named("Ofen Pass")).toBe("Ofenpass");
    expect(named("Pass dal Fuorn")).toBe("Pass dal Fuorn");
    expect(named("Buffalora")).toBe("Pass dal Fuorn");
    expect(named("Start")).toBe("Pass dal Fuorn");
  });

  it("takes a local name last", () => {
    const flur = place("place", "Flur", 0.01, 0, 1500);
    expect(nameOf(flur, place("stop", "Halt", 0.19, 0, 1500))).toBe("Halt");
    expect(nameOf(flur)).toBe("Flur");
  });

  it("has the kind of the place it is named after, and its elevation where its own isn't known", () => {
    for (const kind of ["hut", "summit", "pass", "stop", "lift", "place"] as const) {
      expect(namedEnd(end, new NamedPlaces([place(kind, "Ort", 0.01, 0, 1510)]))).toMatchObject({
        placeKind: kind,
        elevationM: 1500,
      });
    }
    const abroad = { ...end, elevationM: null };
    expect(namedEnd(abroad, new NamedPlaces([place("stop", "Halt", 0.01, 0, 1510)])).elevationM).toBe(1510);
    expect(namedEnd(end, new NamedPlaces([]))).not.toHaveProperty("placeKind");
  });

  it("stays as it is with nothing near", () => {
    expect(nameOf(place("stop", "Halt", 0.25, 0, 1500), place("hut", "Hütte", 0.15, 0, 1500))).toBe("Start");
  });
});

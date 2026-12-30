import { describe, expect, it } from "vitest";
import { NamedPlaces } from "../../tours/named-places";
import { hutChanges, hutPlace, parseHutsAbroad, type HutAbroad } from "./huts-abroad";

const NO_NAMES = new NamedPlaces([]);
const aosta = {
  type: "way",
  id: 2,
  center: { lat: 45.98, lon: 7.5 },
  tags: { tourism: "alpine_hut", name: "Rifugio Aosta" },
};

describe("parseHutsAbroad", () => {
  it("reads huts", () => {
    const bivouac = { type: "node", id: 10, lat: 46, lon: 8, tags: { name: "Bivacco" } };
    expect(parseHutsAbroad({ elements: [aosta, bivouac] }, NO_NAMES).huts).toEqual([
      { id: "way/2", name: "Rifugio Aosta", lat: 45.98, lon: 7.5 },
      { id: "node/10", name: "Bivacco", lat: 46, lon: 8 },
    ]);
  });

  it("leaves out and counts those without a name, and swisstopo's", () => {
    const official = (name: string, lat: number) =>
      new NamedPlaces([{ id: "1", kind: "hut", name, position: { lat, lon: 7.5 }, elevationM: 2788 }]);
    const elements = [{ ...aosta, tags: {} }, aosta];
    expect(parseHutsAbroad({ elements }, official("Rif. Aosta CAI", 45.9802))).toEqual({
      huts: [],
      unnamed: 1,
      official: 1,
    });
    // An inn 100 m from it is another place.
    expect(parseHutsAbroad({ elements }, official("Belvédère", 45.981)).huts).toHaveLength(1);
  });
});

it("fails when the answer has the Swiss huts too", () => {
  const position = { lat: 45.98, lon: 7.5 };
  const names = new NamedPlaces([{ id: "1", kind: "hut", name: "Rifugio Aosta", position, elevationM: 2788 }]);
  const elements = Array.from({ length: 51 }, (_, id) => ({ ...aosta, id }));
  expect(() => parseHutsAbroad({ elements }, names)).toThrow("51 of the huts");
});

const hut = (id: number, change: Partial<HutAbroad> = {}): HutAbroad => ({
  id: `node/${id}`,
  name: `Hut ${id}`,
  lon: 7.5,
  lat: 45.98,
  elevationM: 2781,
  ...change,
});

it("is a hut on a tour that isn't swisstopo's", () => {
  expect(hutPlace(hut(1))).toEqual({
    id: "osm-node/1",
    kind: "hut",
    name: "Hut 1",
    position: { lon: 7.5, lat: 45.98 },
    elevationM: 2781,
    isUnofficial: true,
  });
});

describe("hutChanges", () => {
  const before = Array.from({ length: 20 }, (_, id) => hut(id));

  it("names what a run changes", () => {
    const after = [hut(0, { name: "New name" }), hut(1, { lat: 45.982 }), hut(2, { lat: 45.9801 }), ...before.slice(4)];
    expect(hutChanges(before, [...after, hut(20)])).toEqual({
      added: ["Hut 20"],
      removed: ["Hut 3"],
      renamed: ["Hut 0 → New name"],
      moved: ["Hut 1"],
    });
  });

  it("fails when more than a tenth of the huts are gone", () => {
    expect(hutChanges(before, before.slice(2)).removed).toHaveLength(2);
    expect(() => hutChanges(before, before.slice(3))).toThrow("Only 17 huts abroad, 20 before");
  });
});

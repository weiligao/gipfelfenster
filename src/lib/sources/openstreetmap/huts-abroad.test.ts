import { describe, expect, it } from "vitest";
import { NamedPlaces } from "../../tours/named-places";
import { hutsAbroad, parseHutsAbroad } from "./huts-abroad";

const NO_NAMES = new NamedPlaces([]);
const aosta = {
  type: "way",
  id: 2,
  center: { lat: 45.98, lon: 7.5 },
  tags: { tourism: "alpine_hut", name: "Rifugio Aosta" },
};

describe("parseHutsAbroad", () => {
  it("reads huts, sorted by ID", () => {
    const bivouac = { type: "node", id: 10, lat: 46, lon: 8, tags: { name: "Bivacco" } };
    const other = { ...bivouac, id: 9 };
    expect(parseHutsAbroad({ elements: [aosta, bivouac, other] }, NO_NAMES).huts).toEqual([
      { id: "node/9", name: "Bivacco", lat: 46, lon: 8 },
      { id: "node/10", name: "Bivacco", lat: 46, lon: 8 },
      { id: "way/2", name: "Rifugio Aosta", lat: 45.98, lon: 7.5 },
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

it("has the file's huts as places that aren't swisstopo's, each once", () => {
  const huts = hutsAbroad();
  expect(huts.length).toBeGreaterThan(200);
  expect(new Set(huts.map(({ id }) => id)).size).toBe(huts.length);
  expect(huts.find(({ name }) => name === "Rifugio Maria Luisa")).toMatchObject({
    id: expect.stringMatching(/^osm-(node|way)\/\d+$/),
    kind: "hut",
    isUnofficial: true,
  });
});

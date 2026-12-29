import { describe, expect, it } from "vitest";
import { NamedPlaces } from "../../tours/named-places";
import { hutsAbroad, parseHutsAbroad } from "./huts-abroad";

const NO_NAMES = new NamedPlaces([]);
const aosta = {
  type: "way",
  id: 2,
  center: { lat: 45.98, lon: 7.5 },
  tags: { tourism: "alpine_hut", name: "Rifugio Aosta", ele: "2781" },
};
const withTags = (tags: Record<string, string>) => ({ ...aosta, tags: { ...aosta.tags, ...tags } });

describe("parseHutsAbroad", () => {
  it("reads huts, sorted by ID", () => {
    const bivouac = { type: "node", id: 10, lat: 46, lon: 8, tags: { name: "Bivacco", ele: "3000.6" } };
    const other = { ...bivouac, id: 9 };
    expect(parseHutsAbroad({ elements: [aosta, bivouac, other] }, NO_NAMES).huts).toEqual([
      { id: "node/9", name: "Bivacco", lat: 46, lon: 8, elevationM: 3001 },
      { id: "node/10", name: "Bivacco", lat: 46, lon: 8, elevationM: 3001 },
      { id: "way/2", name: "Rifugio Aosta", lat: 45.98, lon: 7.5, elevationM: 2781 },
    ]);
  });

  it("reads elevations however written", () => {
    const elevationOf = (ele: string) =>
      parseHutsAbroad({ elements: [withTags({ ele })] }, NO_NAMES).huts[0]?.elevationM;
    expect(["2781 m", "2,781", "2781m", "about 2700", "2781;2790"].map(elevationOf)).toEqual([
      2781,
      2781,
      2781,
      undefined,
      undefined,
    ]);
  });

  it("leaves out and counts those without a name or an elevation, and swisstopo's", () => {
    const official = (name: string, lat: number) =>
      new NamedPlaces([{ id: "1", kind: "hut", name, position: { lat, lon: 7.5 }, elevationM: 2788 }]);
    const elements = [withTags({ name: "" }), withTags({ ele: "" }), aosta];
    expect(parseHutsAbroad({ elements }, official("Rif. Aosta CAI", 45.9802))).toEqual({
      huts: [],
      unnamed: 1,
      withoutElevation: 1,
      official: 1,
    });
    // An inn 100 m from it is another place.
    expect(parseHutsAbroad({ elements }, official("Belvédère", 45.981)).huts).toHaveLength(1);
  });
});

it("fails when the answer has the Swiss huts too", () => {
  const names = parseHutsAbroad({ elements: [aosta] }, NO_NAMES).huts.map(({ id, name, lat, lon, elevationM }) => ({
    id,
    kind: "hut" as const,
    name,
    position: { lat, lon },
    elevationM,
  }));
  const elements = Array.from({ length: 51 }, (_, id) => ({ ...aosta, id }));
  expect(() => parseHutsAbroad({ elements }, new NamedPlaces(names))).toThrow("51 of the huts");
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

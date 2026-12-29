import { expect, it } from "vitest";
import { placeReader } from "@/lib/sources/swissnames/place";
import { lv95ToLonLat } from "@/lib/geo";
import { readNamedPlaces } from "./read";

const FIXTURE = "src/lib/sources/swissnames/fixtures/places.csv";

it("reads each kind of place, each once under its first official name", async () => {
  const places = await readNamedPlaces(FIXTURE);
  const near = (east: number, north: number) =>
    places
      .near(lv95ToLonLat([east, north]), 0.05, ["summit", "pass", "hut", "stop", "lift", "place"])
      .map(({ place }) => [place.kind, place.name, place.elevationM]);
  expect(near(2_693_824, 1_164_205)).toEqual([["summit", "Six Madun", 2928]]);
  expect(near(2_674_958, 1_158_317)).toEqual([["pass", "Furkapass", 2424]]);
  expect(near(2_694_161, 1_165_773)).toEqual([["hut", "Badushütte", 2507]]);
  expect(near(2_563_238, 1_152_059)).toEqual([["stop", "Les Paccots, Les Rosalys", 1105]]);
  expect(near(2_567_752, 1_155_207)).toEqual([["lift", "Le Moléson", 1985]]);
  expect(near(2_694_373, 1_168_225)).toEqual([
    ["place", "Oberalppass/Pass Alpsu", 2042],
    ["pass", "Oberalppass", 2044],
  ]);
  // The file has "Passo del Sempione" first.
  expect(near(2_645_225, 1_122_198)).toEqual([["pass", "Simplonpass", 1996]]);
  // A bivouac whose use the data doesn't know.
  expect(near(2_643_866, 1_140_851)).toEqual([["hut", "Fusshornbiwak", 2790]]);
  // An inn at 506 m isn't a hut.
  expect(near(2_662_952, 1_270_837)).toEqual([]);
});

it("keeps a place's other names", async () => {
  const places = await readNamedPlaces(FIXTURE);
  const [pass] = places.near(lv95ToLonLat([2_645_225, 1_122_198]), 0.05, ["pass"]);
  expect(pass?.place.otherNames).toEqual(["Passo del Sempione"]);
});

it("adds the places it lacks", async () => {
  const position = { lon: 7.5, lat: 45.98 };
  const hut = { id: "osm-way/1", kind: "hut" as const, name: "Rifugio Aosta", position, elevationM: 2781 };
  const places = await readNamedPlaces(FIXTURE, [hut]);
  expect(places.near(position, 0.05, ["hut"]).map(({ place }) => place)).toEqual([hut]);
  expect(places.near(lv95ToLonLat([2_694_161, 1_165_773]), 0.05, ["hut"])).toHaveLength(1);
});

it("throws when a column is missing, so a changed format fails the import", () => {
  expect(() => placeReader("UUID;NAME;OBJEKTART;E;N;Z")).toThrow("GEBAEUDENUTZUNG");
});

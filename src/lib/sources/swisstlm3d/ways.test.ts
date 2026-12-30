import { describe, expect, it } from "vitest";
import { dbf, shp, type Way } from "./fixtures/shapefile";
import { readLines, readWalkable } from "./ways";

const WAYS: Way[] = [
  {
    type: "1m Weg",
    points: [
      [2_600_000, 1_200_000, 500],
      [2_600_010, 1_200_000, 510],
    ],
  },
  {
    type: "Autobahn",
    points: [
      [2_600_000, 1_200_000, 500],
      [2_600_010, 1_200_000, 500],
    ],
  },
  {
    type: "4m Strasse",
    restriction: "Gesperrt",
    points: [
      [2_600_000, 1_200_000, 500],
      [2_600_010, 1_200_000, 500],
    ],
  },
  {
    type: "10m Strasse",
    points: [
      [2_600_010, 1_200_000, 510],
      [2_600_020, 1_200_005, 511],
      [2_600_030, 1_200_000, 512],
    ],
  },
];

/** A file in chunks that end anywhere, as a download has them. */
async function* chunked(bytes: Uint8Array, size = 37): AsyncGenerator<Uint8Array> {
  for (let i = 0; i < bytes.length; i += size) {
    yield await Promise.resolve(bytes.subarray(i, i + size));
  }
}
const collect = async (file: Uint8Array, walkable: boolean[]) => {
  const lines = [];
  for await (const line of readLines(chunked(file), walkable)) {
    lines.push([...line]);
  }
  return lines;
};

describe("readWalkable", () => {
  it("leaves out motorways and closed roads", async () => {
    expect(await readWalkable(chunked(dbf(WAYS)))).toEqual([true, false, false, true]);
  });

  it("fails on a table without the columns", async () => {
    const file = dbf(WAYS);
    file.write("OBJEKT_ART", 64, "latin1");
    await expect(readWalkable(chunked(file))).rejects.toThrow("no column OBJEKTART");
  });
});

describe("readLines", () => {
  it("reads the lines of the ways wanted, with elevations", async () => {
    expect(await collect(shp(WAYS), [true, false, false, true])).toEqual([
      [2_600_000, 1_200_000, 500, 2_600_010, 1_200_000, 510],
      [2_600_010, 1_200_000, 510, 2_600_020, 1_200_005, 511, 2_600_030, 1_200_000, 512],
    ]);
  });

  it("fails on a cut-off file and on a line in several parts", async () => {
    await expect(collect(shp(WAYS).subarray(0, 300), [true, true, true, true])).rejects.toThrow("ends in the middle");
    await expect(collect(shp(WAYS, 2), [true])).rejects.toThrow("single line");
  });
});

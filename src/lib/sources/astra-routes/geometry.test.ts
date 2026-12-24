import { describe, expect, it } from "vitest";
import { lineBlob } from "./fixtures/line-blob";
import { readLine } from "./geometry";

describe("readLine", () => {
  it("joins the parts, which share their ends, and converts them to WGS84 with elevations", () => {
    const line = readLine(
      lineBlob(
        [
          [2_600_000, 1_200_000, 500],
          [2_601_000, 1_200_000, 600],
        ],
        [
          [2_601_000, 1_200_000, 600],
          [2_602_000, 1_200_000, 700],
        ],
      ),
    );
    expect(line.map((vertex) => vertex.elevationM)).toEqual([500, 600, 700]);
    expect(line[0]?.lon).toBeCloseTo(7.43863, 4);
    expect(line[0]?.lat).toBeCloseTo(46.95108, 4);
  });

  it("throws on another format", () => {
    const line = lineBlob([[2_600_000, 1_200_000, 500]]);
    expect(() => readLine(new Uint8Array([1, 2, ...line.slice(2)]))).toThrow("Not a GeoPackage geometry");
    // A MultiLineString without elevations.
    const flat = line.slice();
    new DataView(flat.buffer).setUint32(9, 5, true);
    expect(() => readLine(flat)).toThrow("Expected geometry type 1005, found 5");
  });
});

import { describe, expect, it } from "vitest";
import { MAP_GRID } from "../../weather/maps";
import { iconMaps } from "./icon-maps";

const PIXELS = MAP_GRID.width * MAP_GRID.height;

/** The extractor's file: 07 to 14 UTC, in winter 8 to 15 Swiss time; `first` is the first pixel's precipitation. */
function file(first: (hour: number) => number): Uint8Array {
  const hours = Array.from({ length: 8 }, (_, i) => i + 7);
  const times = hours.map((hour) => `2026-12-15T${String(hour).padStart(2, "0")}:00Z`);
  return Buffer.concat([
    Buffer.from(`${JSON.stringify({ hours: times })}\n`),
    ...hours.flatMap((hour) => {
      const precipitation = new Float32Array(PIXELS);
      precipitation[0] = first(hour);
      const clouds = new Float32Array(PIXELS).fill(90);
      return [Buffer.from(precipitation.buffer), Buffer.from(clouds.buffer)];
    }),
  ]);
}

describe("iconMaps", () => {
  it("reads the hours' pictures in Swiss time", () => {
    // 11 UTC is 12 in Switzerland: the afternoon's first hour.
    const maps = iconMaps(file((hour) => (hour === 11 ? 3 : 0)));
    const wet = maps.filter(({ layer }) => layer === "precipitation");
    expect(wet.map(({ half, classes }) => [half, classes[0], classes[1], classes.length])).toEqual([
      ["morning", 0, 0, PIXELS],
      ["afternoon", 4, 0, PIXELS],
    ]);
    expect(maps.filter(({ layer }) => layer === "clouds").every(({ classes }) => classes.every((c) => c === 3))).toBe(
      true,
    );
  });

  it("refuses a file that was cut short", () => {
    expect(() => iconMaps(file(() => 0).subarray(0, -4))).toThrow("The extractor's maps have");
  });
});

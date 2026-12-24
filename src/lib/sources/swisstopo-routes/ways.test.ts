import { describe, expect, it } from "vitest";
import type { Vertex } from "../geopackage";
import { waysThrough } from "./ways";

/** A straight part between two places, given in units of 100 m, with a vertex every 25 m. */
function part(from: [number, number], to: [number, number]): Vertex[] {
  const steps = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) * 4);
  return Array.from({ length: steps + 1 }, (_, i): Vertex => {
    const at = (axis: 0 | 1) => 100 * (from[axis] + (i / steps) * (to[axis] - from[axis]));
    return [at(0), at(1), 0];
  });
}
const SUMMIT: Vertex = [0, 1000, 0];
/** Where each way starts and ends and how long it is, in units of 100 m, whichever way it is listed. */
const summary = (ways: Vertex[][]) =>
  ways
    .map((way) => {
      const name = (place?: Vertex) => (place ? `${Math.round(place[0] / 100)},${Math.round(place[1] / 100)}` : "");
      const meters = way.reduce((sum, [east, north], i) => {
        const before = way[i - 1];
        return before ? sum + Math.hypot(east - before[0], north - before[1]) : 0;
      }, 0);
      return `${[name(way[0]), name(way.at(-1))].sort().join(" – ")}: ${Math.round(meters / 100)}`;
    })
    .sort();

describe("waysThrough", () => {
  it("has one way through a line in one part, wherever the target is", () => {
    const line = part([0, 0], [0, 20]);
    expect(waysThrough([line], SUMMIT)).toEqual([line]);
  });

  it("goes up from each of two starts, or from one to the other", () => {
    const ways = waysThrough([part([0, 0], [0, 10]), part([5, 5], [0, 5])], SUMMIT);
    expect(summary(ways)).toEqual(["0,0 – 0,10: 10", "0,0 – 5,5: 20", "0,10 – 5,5: 10"]);
  });

  it("goes back to the start around a loop, with the same way to it and back", () => {
    const loop = [...part([0, 4], [3, 7]), ...part([3, 7], [0, 10]), ...part([0, 10], [0, 4])];
    const ways = waysThrough([part([0, 0], [0, 4]), loop], SUMMIT);
    expect(summary(ways)).toEqual(["0,0 – 0,0: 22", "0,0 – 0,10: 10", "0,0 – 0,10: 12"]);
  });

  it("goes to a summit beside the way and on", () => {
    const ways = waysThrough([part([-5, 5], [5, 5]), part([0, 5], [0, 10])], SUMMIT);
    expect(summary(ways)).toEqual(["-5,5 – 0,10: 10", "-5,5 – 5,5: 20", "0,10 – 5,5: 10"]);
  });

  it("joins the parts of one line, in any order", () => {
    const ways = waysThrough([part([0, 15], [0, 10]), part([0, 0], [0, 10])], SUMMIT);
    expect(summary(ways)).toContain("0,0 – 0,15: 15");
  });

  it("starts anywhere on a loop without a free end", () => {
    const ways = waysThrough([part([0, 0], [0, 10]), [...part([0, 10], [5, 5]), ...part([5, 5], [0, 0])]], SUMMIT);
    expect(summary(ways)).toContain("0,0 – 0,0: 24");
  });

  it("has no way through a line with a gap", () => {
    expect(waysThrough([part([0, 0], [0, 4]), part([0, 6], [0, 10])], SUMMIT)).toEqual([]);
  });
});

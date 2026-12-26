import { describe, expect, it } from "vitest";
import { placeTarget, type Stated } from "./placement";

const UP = [1000, 1400, 1800, 2000];
/** A line whose ends are far apart, unless told otherwise. */
const place = (elevations: number[], stated: Omit<Stated, "isHut">, gapM = 5000, isHut = false) =>
  placeTarget(elevations, { lengthM: 8000, gapM }, { ...stated, isHut }, null);

describe("placeTarget", () => {
  describe("with as much up as down stated, a round trip", () => {
    const stated = { targetM: 2010, ascentM: 1000, descentM: 1000 };

    it("goes up to the target and back, whichever way the line is drawn", () => {
      expect(place(UP, stated)).toEqual({
        shape: "out-and-back",
        reversed: false,
        targetIndex: 3,
        reachesTarget: true,
        difference: 0,
      });
      expect(place(UP.toReversed(), stated)).toMatchObject({ shape: "out-and-back", reversed: true, targetIndex: 3 });
    });

    it("does so without a stated descent, too", () => {
      expect(place([1000, 1500, 1300, 2000], { ...stated, ascentM: 1200, descentM: null })).toMatchObject({
        shape: "out-and-back",
        difference: 0,
      });
    });

    it("does so when the stated values don't fit the line", () => {
      expect(place(UP, { ...stated, ascentM: 600, descentM: 600 })).toMatchObject({
        shape: "out-and-back",
        reversed: false,
        difference: 800,
      });
    });

    it("may count the ups and downs of the whole tour", () => {
      const total = { ...stated, ascentM: 1700, descentM: 1700 };
      expect(place([1000, 1500, 1150, 2000], total)).toMatchObject({ shape: "out-and-back", difference: 0 });
    });

    it("is a loop when the line comes back to its start, up to 500 m from it", () => {
      expect(place([1000, 2000, 1010], stated, 450)).toMatchObject({ shape: "loop", targetIndex: 1 });
    });

    it("goes on past the target when the line ends elsewhere", () => {
      expect(place([1000, 2000, 990], stated, 600)).toMatchObject({ shape: "through", targetIndex: 1 });
    });
  });

  describe("with different values stated, one way", () => {
    it("ends at a hut", () => {
      // Jungfraujoch to the Konkordiahütte: down the glacier, then up to the hut.
      expect(place([3450, 2710, 2860], { targetM: 2850, ascentM: 150, descentM: 740 }, 5000, true)).toEqual({
        shape: "through",
        reversed: false,
        targetIndex: 2,
        reachesTarget: true,
        difference: 0,
      });
    });

    it("goes on past the target, in the direction that fits", () => {
      const over = [1000, 2000, 700];
      const stated = { targetM: 2000, ascentM: 1000, descentM: 1300 };
      expect(place(over, stated)).toMatchObject({ shape: "through", reversed: false, targetIndex: 1, difference: 0 });
      expect(place(over, { ...stated, ascentM: 1300, descentM: 1000 })).toMatchObject({ reversed: true });
    });

    it("goes in the closer direction when both fit: the Eggerhorn from Binn", () => {
      const over = [1400, 2503, 1296];
      const stated = { targetM: 2503, ascentM: 1100, descentM: 1200 };
      expect(place(over, stated)).toMatchObject({ reversed: false, difference: 0 });
      expect(place(over.toReversed(), stated)).toMatchObject({ reversed: true, difference: 0 });
      // The Wannehörli from Schönried: 1150 m up, 1120 m down, and the line has more of both.
      const up = [1230, 2430, 1269];
      const wannehoerli = { targetM: 2430, ascentM: 1150, descentM: 1120 };
      expect(place(up, wannehoerli)).toMatchObject({ reversed: false, difference: 0 });
      expect(place(up.toReversed(), wannehoerli)).toMatchObject({ reversed: true, difference: 0 });
    });

    it("shows only the way there when the way down isn't drawn", () => {
      // The Kronberg from the Schwägalp.
      expect(place([1350, 1660], { targetM: 1662, ascentM: 330, descentM: 980 })).toMatchObject({
        shape: "way-there",
        reversed: false,
        targetIndex: 1,
      });
      // The Rheinwaldhorn: only what goes down on the way up is stated.
      const dips = { targetM: 3402, ascentM: 1360, descentM: 60 };
      expect(place([2100, 2500, 2440, 3402], dips)).toMatchObject({ shape: "way-there", difference: 0 });
    });

    it("is a loop only up to 200 m from its start", () => {
      const stated = { targetM: 2000, ascentM: 1000, descentM: 1200 };
      expect(place([1000, 2000, 1010], stated, 150)).toMatchObject({ shape: "loop" });
      expect(place([1000, 2000, 1010], stated, 450)).toMatchObject({ shape: "through" });
    });
  });

  it("doesn't take a short line for a loop", () => {
    const stated = { targetM: 3724, isHut: false, ascentM: 1000, descentM: 1000 };
    expect(placeTarget([3660, 3709], { lengthM: 420, gapM: 300 }, stated, null)).toMatchObject({
      shape: "out-and-back",
    });
  });

  it("runs down from the target without a stated ascent", () => {
    const stated = { targetM: 2000, ascentM: null, descentM: 1000 };
    const down = { shape: "through", targetIndex: 0, difference: 0 };
    expect(place(UP, stated)).toMatchObject({ ...down, reversed: true });
    expect(place(UP.toReversed(), stated)).toMatchObject({ ...down, reversed: false });
  });

  it("ends at the closer end when a lift starts near the target's elevation", () => {
    const stated = { targetM: 2625, ascentM: 200, descentM: 130 };
    expect(place([2555, 2500, 2623], stated)).toMatchObject({ reversed: false, targetIndex: 2 });
    expect(place([2623, 2500, 2555], stated)).toMatchObject({ reversed: true, targetIndex: 2 });
  });

  it("takes the line's highest place when it doesn't reach the target", () => {
    expect(place(UP, { targetM: 2101, ascentM: 1100, descentM: 1100 })).toMatchObject({
      shape: "out-and-back",
      reachesTarget: false,
      targetIndex: 3,
    });
    expect(place([1000, 2000, 700], { targetM: 2500, ascentM: 1000, descentM: 1300 })).toMatchObject({
      shape: "through",
      reachesTarget: false,
      targetIndex: 1,
    });
  });

  it("finds a target below the line's highest place", () => {
    expect(place([1000, 2000, 1480, 700], { targetM: 1500, ascentM: 1000, descentM: 1300 })).toMatchObject({
      reachesTarget: true,
      targetIndex: 2,
    });
    // Back from the line's top, with the target on the way.
    expect(place(UP, { targetM: 1790, ascentM: 900, descentM: 900 })).toMatchObject({
      shape: "out-and-back",
      targetIndex: 2,
    });
  });

  it("doesn't count the elevation model's small bumps", () => {
    const bumpy = Array.from({ length: 101 }, (_, i) => 1000 + i * 2 + (i % 2) * 8);
    expect(place(bumpy, { targetM: 1200, ascentM: 200, descentM: 200 })).toMatchObject({ difference: 0 });
  });
});

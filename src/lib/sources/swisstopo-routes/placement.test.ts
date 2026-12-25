import { describe, expect, it } from "vitest";
import { placeTarget } from "./placement";

const UP = [1000, 1400, 1800, 2000];

describe("placeTarget", () => {
  it("goes up to the target and back, whichever way the line is drawn", () => {
    const stated = { targetM: 2010, ascentM: 1000, descentM: 1000 };
    expect(placeTarget(UP, stated)).toEqual({
      difference: 0,
      reversed: false,
      shape: "out-and-back",
      targetIndex: 3,
      reachesTarget: true,
      directed: true,
      ascentM: 1000,
      descentM: 1000,
      fits: true,
    });
    expect(placeTarget(UP.toReversed(), stated)).toMatchObject({ reversed: true, targetIndex: 3, fits: true });
  });

  it("goes back too when the descent isn't given or only counts what goes down on the way up", () => {
    const profile = [1000, 1500, 1300, 2000];
    const back = { shape: "out-and-back", fits: true };
    expect(placeTarget(profile, { targetM: 2000, ascentM: 1200, descentM: null })).toMatchObject(back);
    expect(placeTarget(profile, { targetM: 2000, ascentM: 1200, descentM: 200 })).toMatchObject(back);
  });

  it("goes on past the target when ascent and descent fit the whole line", () => {
    const over = [1000, 2000, 700];
    expect(placeTarget(over, { targetM: 2000, ascentM: 1000, descentM: 1300 })).toEqual({
      difference: 0,
      reversed: false,
      shape: "through",
      targetIndex: 1,
      reachesTarget: true,
      directed: true,
      ascentM: 1000,
      descentM: 1300,
      fits: true,
    });
    expect(placeTarget(over, { targetM: 2000, ascentM: 1300, descentM: 1000 })).toMatchObject({ reversed: true });
    // As much up as down: it could go either way.
    expect(placeTarget([1000, 2000, 990], { targetM: 2000, ascentM: 1000, descentM: 1000 })).toMatchObject({
      shape: "through",
      directed: false,
    });
  });

  it("takes the way that fits best when the stated values don't, with the line's ascent and descent", () => {
    // The source's way down ends elsewhere, but only the way up is on the map.
    expect(placeTarget(UP, { targetM: 2000, ascentM: 1000, descentM: 1700 })).toMatchObject({
      shape: "out-and-back",
      ascentM: 1000,
      descentM: 1000,
      fits: false,
    });
    expect(placeTarget([1000, 2000, 700], { targetM: 2000, ascentM: 700, descentM: 1100 })).toMatchObject({
      shape: "through",
      reversed: false,
      ascentM: 1000,
      descentM: 1300,
      fits: false,
    });
  });

  it("counts the way there and back when it goes up and down on the way", () => {
    const profile = [1000, 1500, 1300, 2000];
    expect(placeTarget(profile, { targetM: 2000, ascentM: 1000, descentM: 1000 })).toMatchObject({
      shape: "out-and-back",
      ascentM: 1400,
      descentM: 1400,
      fits: false,
    });
  });

  it("goes back from the line's top, too, when the target is on the way", () => {
    expect(placeTarget(UP, { targetM: 1790, ascentM: 900, descentM: 900 })).toMatchObject({
      shape: "out-and-back",
      reversed: false,
      targetIndex: 2,
      ascentM: 1000,
      descentM: 1000,
    });
  });

  it("runs down from the target without a stated ascent", () => {
    const stated = { targetM: 2000, ascentM: null, descentM: 1000 };
    const down = { shape: "through", targetIndex: 0, directed: true, ascentM: 0, descentM: 1000, fits: false };
    expect(placeTarget(UP, stated)).toMatchObject({ ...down, reversed: true });
    expect(placeTarget(UP.toReversed(), stated)).toMatchObject({ ...down, reversed: false });
  });

  it("ends at the closer end when a lift starts near the target's elevation", () => {
    const stated = { targetM: 2625, ascentM: 200, descentM: 130 };
    expect(placeTarget([2555, 2500, 2623], stated)).toMatchObject({ reversed: false, targetIndex: 2 });
    expect(placeTarget([2623, 2500, 2555], stated)).toMatchObject({ reversed: true, targetIndex: 2 });
  });

  it("takes the line's highest place when it doesn't reach the target", () => {
    expect(placeTarget(UP, { targetM: 2101, ascentM: 1100, descentM: 1100 })).toMatchObject({
      shape: "out-and-back",
      reachesTarget: false,
      targetIndex: 3,
    });
    expect(placeTarget([1000, 2000, 700], { targetM: 2500, ascentM: 1000, descentM: 1300 })).toMatchObject({
      shape: "through",
      reachesTarget: false,
      targetIndex: 1,
    });
  });

  it("finds a target below the line's highest place", () => {
    const stated = { targetM: 1500, ascentM: 1000, descentM: 1300 };
    expect(placeTarget([1000, 2000, 1480, 700], stated)).toMatchObject({ reachesTarget: true, targetIndex: 2 });
  });

  it("doesn't count the elevation model's small bumps", () => {
    const bumpy = Array.from({ length: 101 }, (_, i) => 1000 + i * 2 + (i % 2) * 8);
    expect(placeTarget(bumpy, { targetM: 1200, ascentM: 200, descentM: 200 })).toMatchObject({ fits: true });
  });
});

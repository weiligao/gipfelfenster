import { describe, expect, it } from "vitest";
import { placeTarget } from "./placement";

const UP = [1000, 1400, 1800, 2000];

describe("placeTarget", () => {
  it("goes up to the target and back, whichever way the line is drawn", () => {
    const stated = { targetM: 2010, ascentM: 1000, descentM: 1000 };
    expect(placeTarget(UP, stated)).toEqual({
      ok: true,
      reversed: false,
      shape: "out-and-back",
      targetIndex: 3,
      directed: true,
    });
    expect(placeTarget(UP.toReversed(), stated)).toMatchObject({ ok: true, reversed: true, targetIndex: 3 });
  });

  it("goes back too when the descent isn't given or only counts what goes down on the way up", () => {
    const profile = [1000, 1500, 1300, 2000];
    expect(placeTarget(profile, { targetM: 2000, ascentM: 1200, descentM: null })).toMatchObject({ ok: true });
    expect(placeTarget(profile, { targetM: 2000, ascentM: 1200, descentM: 200 })).toMatchObject({ ok: true });
  });

  it("goes on past the target when ascent and descent fit the whole line", () => {
    const over = [1000, 2000, 700];
    expect(placeTarget(over, { targetM: 2000, ascentM: 1000, descentM: 1300 })).toEqual({
      ok: true,
      reversed: false,
      shape: "through",
      targetIndex: 1,
      directed: true,
    });
    expect(placeTarget(over, { targetM: 2000, ascentM: 1300, descentM: 1000 })).toMatchObject({ reversed: true });
    // As much up as down: it could go either way.
    expect(placeTarget([1000, 2000, 990], { targetM: 2000, ascentM: 1000, descentM: 1000 })).toMatchObject({
      shape: "through",
      directed: false,
    });
  });

  it("leaves out a tour that goes down elsewhere than its line", () => {
    expect(placeTarget(UP, { targetM: 2000, ascentM: 1000, descentM: 1700 })).toEqual({
      ok: false,
      reason: "descends-elsewhere",
    });
  });

  it("leaves out a line that doesn't reach the target or doesn't climb as stated", () => {
    const contradicts = { ok: false, reason: "line-contradicts" };
    expect(placeTarget(UP, { targetM: 2041, ascentM: 1000, descentM: 1000 })).toEqual(contradicts);
    expect(placeTarget(UP, { targetM: 2000, ascentM: 600, descentM: 600 })).toEqual(contradicts);
    expect(placeTarget([1000, 2000, 700], { targetM: 1500, ascentM: 1000, descentM: 1300 })).toEqual(contradicts);
  });

  it("doesn't count the elevation model's small bumps", () => {
    const bumpy = Array.from({ length: 101 }, (_, i) => 1000 + i * 2 + (i % 2) * 8);
    expect(placeTarget(bumpy, { targetM: 1200, ascentM: 200, descentM: 200 })).toMatchObject({ ok: true });
  });
});

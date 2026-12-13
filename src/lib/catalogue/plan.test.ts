import { describe, expect, it } from "vitest";
import { planFetch, type StoredVersion } from "./plan";

const listed = new Map([
  [1, 3], // unchanged
  [2, 5], // newer than stored
  [3, 1], // new
  [4, 2], // withdrawn before, listed again
]);
const stored = new Map<number, StoredVersion>([
  [1, { version: 3, withdrawn: false }],
  [2, { version: 4, withdrawn: false }],
  [4, { version: 2, withdrawn: true }],
  [5, { version: 9, withdrawn: false }], // no longer listed
  [6, { version: 1, withdrawn: true }], // already withdrawn
]);

describe("planFetch", () => {
  it("fetches new, changed and relisted routes and withdraws the unlisted", () => {
    expect(planFetch(listed, stored, false)).toEqual({ fetch: [2, 3, 4], withdraw: [5] });
  });

  it("fetches every listed route in a full run", () => {
    expect(planFetch(listed, stored, true)).toEqual({ fetch: [1, 2, 3, 4], withdraw: [5] });
  });

  it("fetches everything on the first run", () => {
    expect(planFetch(listed, new Map(), false)).toEqual({ fetch: [1, 2, 3, 4], withdraw: [] });
  });
});

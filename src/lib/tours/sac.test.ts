import { expect, it } from "vitest";
import { isSacHut, SAC_PAGES, sacTarget } from "./sac";

it("reads the target from the address and knows which are huts", () => {
  expect(sacTarget(`${SAC_PAGES}2244/skitouren/4793`)).toBe(2244);
  expect(sacTarget(`${SAC_PAGES}2147000061/skitouren/2942`)).toBe(2_147_000_061);
  expect(sacTarget("https://www.camptocamp.org/routes/2244/fr")).toBeNull();
  expect([isSacHut(2244), isSacHut(2_147_000_061)]).toEqual([false, true]);
});

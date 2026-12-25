import { expect, it } from "vitest";
import { mayNeedSacLogin, SAC_PAGES, sacTarget } from "./sac";

it("reads the target from the address and knows which pages are for members", () => {
  const summit = `${SAC_PAGES}2244/skitouren/4793`;
  const hut = `${SAC_PAGES}2147000061/skitouren/2942`;
  expect([sacTarget(summit), sacTarget(hut)]).toEqual([2244, 2_147_000_061]);
  expect([mayNeedSacLogin(summit), mayNeedSacLogin(hut)]).toEqual([true, false]);
  const elsewhere = "https://www.camptocamp.org/routes/2244/fr";
  expect([sacTarget(elsewhere), mayNeedSacLogin(elsewhere)]).toEqual([null, false]);
});

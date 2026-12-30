import { expect, it } from "vitest";
import { tourIdFrom } from "./favorites";

it("reads a tour's ID, and nothing the database couldn't hold", () => {
  expect(tourIdFrom("12")).toBe(12);
  expect(tourIdFrom("2147483647")).toBe(2_147_483_647);
  for (const value of [null, "", "0", "-1", "1.5", "012", "1e3", "2147483648", "12 "]) {
    expect(tourIdFrom(value)).toBeNull();
  }
});

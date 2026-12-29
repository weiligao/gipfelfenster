import { describe, expect, it } from "vitest";
import { sbbLink, sbbSearchLink } from "./sbb-link";

const ZURICH = { id: "8503000", name: "Zürich HB" };
const BERN = { id: "8507000", name: "Bern" };

describe("sbbLink", () => {
  it("opens the journey in the format sbb.ch shares", () => {
    // Checked by hand on sbb.ch: opens the 07:02 Zürich HB → Bern on 16.12.2026.
    expect(sbbLink(ZURICH, BERN, "2026-12-16", 7 * 60, "de")).toBe(
      "https://www.sbb.ch/de?stops=Z%C3%BCrich+HB_I8503000%7EBern_I8507000&day=2026-12-16&time=07_00&moment=dep&selected_trip=0&trip=0_0",
    );
  });

  it("moves a departure after midnight to the next day, across a month", () => {
    const url = new URL(sbbLink(BERN, ZURICH, "2026-12-31", 24 * 60 + 15, "en"));
    expect(url.pathname).toBe("/en");
    expect(new URL(sbbLink(BERN, ZURICH, "2026-12-31", 0, "fr")).pathname).toBe("/fr");
    expect(url.searchParams.get("day")).toBe("2027-01-01");
    expect(url.searchParams.get("time")).toBe("00_15");
  });
});

it("opens the timetable to a stop on a day, without a connection", () => {
  const stop = { id: "8510414", name: "Zweisimmen, Sparenmoos" };
  expect(sbbSearchLink(BERN, stop, "2026-12-16", "de")).toBe(
    "https://www.sbb.ch/de?stops=Bern_I8507000%7EZweisimmen%2C+Sparenmoos_I8510414&day=2026-12-16",
  );
});

import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { CLIMB_BOUNDS, parseTourSearch } from "@/lib/tour-search";
import { fromSearch, type FilterState } from "../useFilterState";
import { advancedChips } from "./chips";

const state = (change: Partial<FilterState> = {}): FilterState => ({
  ...fromSearch(parseTourSearch({}), "2026-12-15"),
  ...change,
});

describe("advancedChips", () => {
  it("lists nothing for the default filters", () => {
    expect(advancedChips(state(), de)).toEqual([]);
  });

  it("gives every advanced filter a chip whose change clears it", () => {
    const set = state({
      ascentM: { min: CLIMB_BOUNDS.min, max: 1000 },
      descentM: { min: 500, max: 500 },
      stops: [],
      withoutConnection: true,
      withReports: true,
      checks: ["merged"],
      sources: ["swisstopo"],
      minWeather: "any",
      minConditions: "any",
    });
    const chips = advancedChips(set, de);
    expect(chips).toHaveLength(9);
    expect(chips.map(({ label }) => label)).toEqual(
      expect.arrayContaining([
        "Haltestelle: Beliebig",
        "Auch ohne Verbindung an diesem Tag",
        "Aufstieg: Bis 1'000 m",
        "Abstieg: 500 m",
      ]),
    );
    const cleared = chips.reduce<FilterState>((current, chip) => ({ ...current, ...chip.clear }), set);
    expect(cleared).toEqual(state());
  });
});

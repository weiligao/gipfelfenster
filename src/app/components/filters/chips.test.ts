import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { ASCENT_BOUNDS, parseTourSearch, UNKNOWN_DAYS } from "@/lib/tour-search";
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
      routeTypes: ["traverse"],
      ascentM: { min: ASCENT_BOUNDS.min, max: 1000 },
      stops: [],
      withoutConnection: true,
      days: [1, 2, UNKNOWN_DAYS],
      withReports: true,
      checks: ["merged"],
      sources: ["swisstopo"],
      minWeather: "any",
      minConditions: "any",
    });
    const chips = advancedChips(set, de);
    expect(chips).toHaveLength(10);
    expect(chips.map(({ label }) => label)).toEqual(
      expect.arrayContaining([
        "Haltestelle: Beliebig",
        "Auch ohne Verbindung an diesem Tag",
        "Dauer: 1 Tag, 2 Tage, Nicht angegeben",
      ]),
    );
    const cleared = chips.reduce<FilterState>((current, chip) => ({ ...current, ...chip.clear }), set);
    expect(cleared).toEqual(state());
  });
});

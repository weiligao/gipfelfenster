import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { fr } from "@/lib/i18n/fr";
import { CLIMB_BOUNDS, parseTourSearch } from "@/lib/tour-search";
import { fromSearch, type FilterState } from "../useFilterState";
import { advancedChips, mainChips } from "./chips";

const state = (change: Partial<FilterState> = {}): FilterState => ({
  ...fromSearch(parseTourSearch({ activity: "ski-tour" }), "2026-12-15"),
  ...change,
});

describe("mainChips", () => {
  it("lists nothing without a limit, also when another activity's grades are limited", () => {
    const { grades } = state();
    expect(mainChips(state({ grades: { ...grades, hiking: { min: 2, max: 3 } } }), de)).toEqual([]);
  });

  it("gives travel time and difficulty a chip whose change clears only it", () => {
    const { grades } = state();
    const set = state({
      travelHours: 4.5,
      grades: { ...grades, skitouring: { min: 2, max: 3 }, hiking: { min: 2, max: 3 } },
    });
    const [travel, grade, ...others] = mainChips(set, de);
    expect(others).toEqual([]);
    expect([travel?.label, grade?.label]).toEqual(["Reisezeit: Bis 4.5 h", "Schwierigkeit: WS – ZS"]);
    expect({ ...set, ...travel?.clear }).toEqual({ ...set, travelHours: state().travelHours });
    expect({ ...set, ...grade?.clear }).toEqual({ ...set, grades: { ...set.grades, skitouring: grades.skitouring } });
  });
});

it("has the grades with the letters of the page's language", () => {
  const { grades } = state();
  const [chip] = mainChips(state({ grades: { ...grades, skitouring: { min: 2, max: 3 } } }), fr);
  expect(chip?.label).toContain("PD – AD");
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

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

describe("the barrier-free filter", () => {
  const hike = (change: Partial<FilterState>) => state({ activity: "hiking", onlyBarrierFree: true, ...change });
  const labels = (set: FilterState) =>
    [mainChips(set, de), advancedChips(set, de)].map((chips) => chips.map(({ label }) => label));

  it("has its levels in a chip that switches it off, and none for the grades", () => {
    const { grades } = state();
    const set = hike({ barrierFree: { min: 1, max: 2 }, grades: { ...grades, hiking: { min: 2, max: 3 } } });
    expect(labels(set)).toEqual([[], ["Hindernisfrei: Bis Mittel"]]);
    const off = { ...set, ...advancedChips(set, de)[0]?.clear };
    expect(labels(off)).toEqual([["Schwierigkeit: T2 – T3"], []]);
    expect(labels(hike({}))).toEqual([[], ["Hindernisfrei: Beliebig"]]);
  });

  it("counts for hikes only", () => {
    expect(labels(state({ onlyBarrierFree: true }))).toEqual([[], []]);
  });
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

it("has a chip for the length of the chosen activity only", () => {
  const { distanceKm: open } = state();
  const distanceKm = { ...open, hiking: { min: 0, max: 12 } };
  const [chip] = advancedChips(state({ activity: "hiking", distanceKm }), de);
  expect(chip).toEqual({ label: "Distanz: Bis 12 km", clear: { distanceKm: open } });
  expect(advancedChips(state({ activity: "cycling", distanceKm }), de)).toEqual([]);
  expect(advancedChips(state({ activity: "skitouring", distanceKm }), de)).toEqual([]);
});

it("has a chip for the style of cross-country trails only", () => {
  const [chip, ...others] = advancedChips(state({ activity: "cross_country_skiing", skiStyle: "classic" }), de);
  expect(chip).toEqual({ label: "Stil: Klassisch", clear: { skiStyle: null } });
  expect(others).toEqual([]);
  expect(advancedChips(state({ activity: "hiking", skiStyle: "classic" }), de)).toEqual([]);
});

it("has a chip for listing closed tours only where closures are shown", () => {
  const [chip, ...others] = advancedChips(state({ activity: "hiking", withClosed: true }), de);
  expect(chip).toEqual({ label: "Auch gesperrte Touren ohne Umleitung", clear: { withClosed: false } });
  expect(others).toEqual([]);
  expect(advancedChips(state({ withClosed: true }), de)).toEqual([]);
});

describe("advancedChips", () => {
  it("lists nothing for the default filters", () => {
    expect(advancedChips(state(), de)).toEqual([]);
  });

  it("gives every advanced filter a chip whose change clears it", () => {
    const set = state({
      ascentM: { min: CLIMB_BOUNDS.min, max: 1000 },
      descentM: { min: 500, max: 500 },
      withoutConnection: true,
      withReports: true,
      minWeather: "any",
      minConditions: "any",
    });
    const chips = advancedChips(set, de);
    expect(chips).toHaveLength(6);
    expect(chips.map(({ label }) => label)).toEqual(
      expect.arrayContaining(["Auch Touren ohne ÖV-Verbindung", "Aufstieg: Bis 1'000 m", "Abstieg: 500 m"]),
    );
    const cleared = chips.reduce<FilterState>((current, chip) => ({ ...current, ...chip.clear }), set);
    expect(cleared).toEqual(state());
  });
});

import { describe, expect, it } from "vitest";
import type { TourSummary } from "./summary";
import { favoriteDay, sortFavorites, type FavoriteDay, type FavoriteTour } from "./favorites";

const rated = (weather: string, conditions: string | null) =>
  ({
    value: { weather: { rating: weather, reasons: [] }, conditions: conditions && { rating: conditions, reasons: [] } },
  }) as unknown as FavoriteDay["weather"];

const day = (change: Partial<FavoriteDay> = {}): FavoriteDay => ({
  date: "2026-12-15",
  activity: "skitouring",
  travel: { minutes: 120 },
  remoteEnds: [],
  unknownEnd: null,
  weather: rated("good", "good"),
  closures: null,
  firing: null,
  withTravel: true,
  withWeather: true,
  isDangerUnknown: false,
  ...change,
});
const POOR = day({ weather: rated("good", "poor") });

const favorite = (id: number, title: string, days: FavoriteDay[]): FavoriteTour => ({
  id,
  activity: "skitouring",
  title,
  lang: "de",
  grade: null,
  site: "camptocamp.org",
  ascentM: null,
  descentM: null,
  climbNote: null,
  days,
});
const order = (tours: FavoriteTour[], sort: "day" | "name" = "day") =>
  sortFavorites(tours, sort).map(({ title }) => title);

describe("sortFavorites", () => {
  it("lists those with the next good day first, then by name, and by name alone when asked", () => {
    const tours = [
      favorite(1, "Nie", [POOR, POOR]),
      favorite(2, "Übermorgen", [POOR, day()]),
      favorite(3, "Morgen B", [day(), POOR]),
      favorite(4, "Morgen A", [day(), day()]),
    ];
    expect(order(tours)).toEqual(["Morgen A", "Morgen B", "Übermorgen", "Nie"]);
    expect(order(tours, "name")).toEqual(["Morgen A", "Morgen B", "Nie", "Übermorgen"]);
  });

  it("counts no day without a connection, but one of a tour without stops or before the travel times", () => {
    const remote = [{}] as unknown as FavoriteDay["remoteEnds"];
    const tours = [
      favorite(1, "Keine Verbindung", [day({ travel: null })]),
      favorite(2, "Ohne Haltestelle", [day({ travel: null, remoteEnds: remote })]),
      favorite(3, "Ohne Fahrplan", [day({ travel: null, withTravel: false })]),
    ];
    expect(order(tours)).toEqual(["Ohne Fahrplan", "Ohne Haltestelle", "Keine Verbindung"]);
  });

  it("counts no day without a rating, except where there is nothing to rate", () => {
    const unrated = { weather: rated("good", null) };
    const tours = [
      favorite(1, "A Skitour", [day(unrated)]),
      favorite(2, "B ohne Prognose", [day({ weather: null })]),
      favorite(3, "Winterwanderweg", [day({ ...unrated, activity: "winter_hiking" })]),
      favorite(4, "Loipe", [day({ ...unrated, activity: "cross_country_skiing" })]),
    ];
    expect(order(tours)).toEqual(["Loipe", "Winterwanderweg", "A Skitour", "B ohne Prognose"]);
  });
});

it("says where the avalanche danger isn't known yet, and only for activities it applies to", () => {
  const summary = (activity: TourSummary["activity"]) =>
    ({ ...day(), activity, weather: null }) as unknown as TourSummary;
  const shown = { date: "2026-12-17", withTravel: true, withWeather: true };
  expect(favoriteDay(summary("skitouring"), { ...shown, withBulletin: false }).isDangerUnknown).toBe(true);
  expect(favoriteDay(summary("skitouring"), { ...shown, withBulletin: true }).isDangerUnknown).toBe(false);
  expect(favoriteDay(summary("hiking"), { ...shown, withBulletin: false }).isDangerUnknown).toBe(false);
});

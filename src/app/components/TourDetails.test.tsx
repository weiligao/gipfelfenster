import { describe, expect, it } from "vitest";
import {
  barrierFreeGrade,
  crossCountryGrade,
  mtbGrade,
  skiGrade,
  viaFerrataGrade,
  wanderlandGrade,
  type Grade,
} from "@/lib/grades";
import { de } from "@/lib/i18n/de";
import type { StatedValues } from "@/lib/tours/imported";
import { dayValues, gradeNote, routeValues, withTime } from "./TourDetails";

const NONE = { ascentMin: null, descentMin: null, walkingMin: null, walkingBackMin: null, distanceKm: null };
const shown = (stated: Partial<StatedValues>) =>
  routeValues({ ...NONE, ...stated }, de).map(({ label, value }) => `${label}: ${value}`);

describe("routeValues", () => {
  it("has the length and the walking time in both directions", () => {
    expect(shown({ walkingMin: 135, walkingBackMin: 85, distanceKm: 3.1 })).toEqual([
      "Distanz: 3.1 km",
      "Gehzeit: 2:15 h, Gegenrichtung 1:25 h",
    ]);
  });

  it("gives a walking time that is the same in both directions once", () => {
    expect(shown({ walkingMin: 75, walkingBackMin: 75 })).toEqual(["Gehzeit: 1:15 h je Richtung"]);
  });

  it("leaves out what the source doesn't state", () => {
    expect(shown({})).toEqual([]);
    expect(shown({ walkingMin: 45 })).toEqual(["Gehzeit: 0:45 h"]);
  });
});

describe("gradeNote", () => {
  const note = (value: Grade | null, name: string) =>
    value &&
    gradeNote(
      {
        value,
        source: { name, url: "https://example.org" },
        license: { name: "Test", url: "https://example.org" },
        asOf: "2026-12-14T03:00:00.000Z",
        method: "stated",
      },
      de,
    );

  it("says what the source gives for a converted grade", () => {
    expect(note(wanderlandGrade("medium"), "SchweizMobil")).toBe(
      "SchweizMobil gibt «Mittel» an, umgerechnet von Gipfelfenster.",
    );
    expect(note(mtbGrade("V3"), "Camptocamp")).toBe("Camptocamp gibt «V3» an, umgerechnet von Gipfelfenster.");
  });

  it("gives a barrier-free trail's level for wheelchairs", () => {
    expect(note(barrierFreeGrade("difficult"), "Wanderland Schweiz")).toBe(
      "Hindernisfreier Weg: Wanderland Schweiz gibt «Schwer» für den Rollstuhl an. Zu Fuss gilt T1.",
    );
  });

  it("says what a cross-country trail's level is about", () => {
    expect(note(crossCountryGrade("easy"), "SchweizMobil")).toBe(
      "Stufe von SchweizMobil nach Länge und Aufstieg, nicht nach Technik.",
    );
  });

  it("names OpenStreetMap, and has nothing to say about a grade with the same steps", () => {
    expect(note(viaFerrataGrade("K3"), "OpenStreetMap")).toBe("Von OpenStreetMap, dort als «K3» angegeben.");
    expect(note(skiGrade("PD+"), "Camptocamp")).toBeNull();
  });
});

describe("dayValues", () => {
  const conditions = (snowCm: number | null) =>
    dayValues(
      {
        activity: "cross_country_skiing",
        travel: null,
        remoteEnds: [],
        unknownEnd: null,
        weather: {
          value: { weather: { rating: "good", reasons: [], flagged: [] }, conditions: null, snowCm },
          source: { name: "MeteoSchweiz", url: "https://example.org" },
          license: { name: "Test", url: "https://example.org" },
          asOf: "2026-12-14T03:00:00.000Z",
          method: "calculated",
        },
      },
      true,
      de,
    ).ratings.find(({ key }) => key === "conditions");

  it("has a cross-country trail's snow instead of a rating, also when there is none", () => {
    expect(conditions(0)).toMatchObject({
      rated: null,
      shown: "Schnee 0 cm",
      missing: `${de.tour.snowShown} ${de.tour.notRated}`,
    });
    expect(conditions(null)).toMatchObject({ shown: null, missing: de.tour.notRated });
  });
});

describe("withTime", () => {
  it("puts the time in brackets after the meters, and has either alone", () => {
    expect(withTime("810 m", 210)).toBe("810 m (3:30 h)");
    expect(withTime("810 m", null)).toBe("810 m");
    // 5 ski tours state a time but no ascent.
    expect(withTime(null, 90)).toBe("1:30 h");
    expect(withTime(null, null)).toBeNull();
  });
});

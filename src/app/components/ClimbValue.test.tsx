import { expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { ClimbNote } from "@/lib/tours/climb-from";
import { climbNoteText } from "./ClimbValue";

const start = { name: "Grindelwald", elevationM: 1030 };
const first: ClimbNote = { elevationM: 2167, name: "First", withLift: true, start, withDescent: true };
const text = (value: ClimbNote | null, key: "ascent" | "descent" = "ascent") =>
  climbNoteText(
    {
      site: "Camptocamp",
      climbNote: value && {
        value,
        source: { name: "Camptocamp", url: "https://example.org" },
        license: { name: "CC BY-SA 3.0", url: "https://example.org" },
        asOf: "2026-12-14T03:00:00.000Z",
        method: "calculated",
      },
    },
    key,
    de,
  )?.replaceAll(/\s/g, " ");

it("says from where the ascent is counted, by name, by elevation or that it isn't known", () => {
  expect(text(first)).toBe(
    "Vermutlich ab First (2'167 m) gezählt, nicht ab Grindelwald (1'030 m). Laut Camptocamp mit Bahn.",
  );
  expect(text({ ...first, name: null, withLift: false })).toBe(
    "Vermutlich ab 2'167 m gezählt, nicht ab Grindelwald (1'030 m).",
  );
  expect(text({ ...first, name: null, elevationM: null, withLift: false })).toBe(
    "Weniger als von Grindelwald (1'030 m) bis zum höchsten Punkt. Camptocamp gibt nicht an, ab wo der Aufstieg gezählt ist.",
  );
  expect(text(null)).toBeUndefined();
});

it("has a note for the descent only if that leads back there", () => {
  expect(text({ ...first, withLift: false }, "descent")).toBe(
    "Vermutlich bis First (2'167 m) gezählt, nicht bis Grindelwald (1'030 m).",
  );
  expect(text({ ...first, withDescent: false }, "descent")).toBeUndefined();
});

import { describe, expect, it } from "vitest";
import { sbbLink } from "./sbb-link";

const ZURICH = { id: "8503000", name: "Zürich HB" };
const ANDERMATT = { id: "8505112", name: "Andermatt" };

function params(url: string) {
  const query = new URL(url).searchParams;
  return {
    stops: JSON.parse(query.get("stops") ?? "null") as unknown,
    date: query.get("date"),
    time: query.get("time"),
  };
}

describe("sbbLink", () => {
  it("names both stops by number and label, with the date and time in quotes", () => {
    const url = sbbLink(ZURICH, ANDERMATT, "2026-12-16", 5 * 60 + 30, "de");
    expect(url.startsWith("https://www.sbb.ch/de?")).toBe(true);
    expect(params(url)).toEqual({
      stops: [
        { value: "8503000", type: "ID", label: "Zürich HB" },
        { value: "8505112", type: "ID", label: "Andermatt" },
      ],
      date: '"2026-12-16"',
      time: '"05:30"',
    });
  });

  it("moves a departure after midnight to the next day, across a month", () => {
    const url = sbbLink(ANDERMATT, ZURICH, "2026-12-31", 24 * 60 + 15, "en");
    expect(url.startsWith("https://www.sbb.ch/en?")).toBe(true);
    expect(params(url)).toMatchObject({ date: '"2027-01-01"', time: '"00:15"' });
  });
});

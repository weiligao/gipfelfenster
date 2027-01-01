import { describe, expect, it } from "vitest";
import { dataHealth, MAX_AGE_HOURS } from "./health";

const NOW = new Date("2026-12-21T06:00:00Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

/** Every row written `hours` ago, except the ones given. */
function updated(hours: number, except: Record<string, Date | undefined> = {}) {
  const rows = new Map(Object.keys(MAX_AGE_HOURS).map((key) => [key, hoursAgo(hours)]));
  for (const [key, at] of Object.entries(except)) {
    if (at) {
      rows.set(key, at);
    } else {
      rows.delete(key);
    }
  }
  return rows;
}

describe("dataHealth", () => {
  it("is ok when every job wrote within its limit", () => {
    const health = dataHealth(updated(2), NOW);
    expect(health.ok).toBe(true);
    expect(health.data.map(({ name }) => name)).toEqual([
      "tours",
      "mountainbikeland",
      "wanderland",
      "snowshoe_trails",
      "winter_trails",
      "cross_country_trails",
      "veloland",
      "swisstopo",
      "via_ferratas",
      "huts_abroad",
      "travel",
      "weather",
      "avalanche",
      "snow",
      "reports",
      "closures",
      "firing",
      "wildlife",
      "links",
    ]);
    expect(health.data[0]).toEqual({ name: "tours", ageHours: 2, maxAgeHours: 192, ok: true });
  });

  it("fails a job that missed more than one run", () => {
    const health = dataHealth(updated(2, { weather: hoursAgo(15) }), NOW);
    expect(health.ok).toBe(false);
    expect(health.data.find(({ name }) => name === "weather")).toEqual({
      name: "weather",
      ageHours: 15,
      maxAgeHours: 15,
      ok: false,
    });
    expect(dataHealth(updated(2, { weather: hoursAgo(14.9) }), NOW).ok).toBe(true);
  });

  it("fails data that was never written", () => {
    const health = dataHealth(updated(2, { links: undefined }), NOW);
    expect(health.ok).toBe(false);
    expect(health.data.at(-1)).toEqual({ name: "links", ageHours: null, maxAgeHours: 192, ok: false });
  });
});

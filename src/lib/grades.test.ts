import { describe, expect, it } from "vitest";
import { skiGrade, snowshoeGrade } from "./grades";

describe("skiGrade", () => {
  it.each([
    ["F", "L"],
    ["PD+", "WS+"],
    ["AD-", "ZS-"],
    ["D", "S"],
    ["TD+", "SS+"],
    ["ED-", "AS-"],
    ["ED5", "EX"],
  ])("shows %s as %s on the SAC ski scale and keeps the original", (original, label) => {
    expect(skiGrade(original)).toMatchObject({ scale: "sac-ski", label, original });
  });

  it("orders grades from easy to hard, with modifiers in between", () => {
    const order = ["F", "F+", "PD-", "PD", "PD+", "AD-", "AD", "AD+", "D-", "D", "D+", "TD", "ED+", "ED4", "ED7"];
    const ranks = order.map((original) => skiGrade(original)?.rank);
    expect(ranks).toEqual([...ranks].sort((a = 0, b = 0) => a - b));
    expect(new Set(ranks.slice(0, -1)).size).toBe(order.length - 1);
  });

  it("gives ED4 and above the same rank", () => {
    expect(skiGrade("ED4")?.rank).toBe(skiGrade("ED7")?.rank);
  });

  it.each(["", "X", "S3", "pd", "PD++"])("returns null for %j", (original) => {
    expect(skiGrade(original)).toBeNull();
  });
});

describe("snowshoeGrade", () => {
  it("shows R1 … R5 as WT1 … WT5 and keeps the original", () => {
    expect(snowshoeGrade("R1")).toEqual({ scale: "sac-snowshoe", label: "WT1", original: "R1", rank: 1 });
    expect(snowshoeGrade("R5")).toEqual({ scale: "sac-snowshoe", label: "WT5", original: "R5", rank: 5 });
  });

  it.each(["", "R0", "R6", "WT2"])("returns null for %j", (original) => {
    expect(snowshoeGrade(original)).toBeNull();
  });
});

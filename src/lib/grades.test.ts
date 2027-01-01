import { describe, expect, it } from "vitest";
import {
  alpineGrade,
  barrierFreeGrade,
  barrierFreeLevel,
  convertedFrom,
  crossCountryGrade,
  cyclingGrade,
  gradeGroups,
  gradeIn,
  hikingGrade,
  iceGrade,
  mountainbikelandGrade,
  mtbGrade,
  rockGrade,
  skiGrade,
  sacSkiGrade,
  sacSnowshoeGrade,
  snowshoeGrade,
  snowshoeTrailGrade,
  viaFerrataGrade,
  wanderlandGrade,
  type Grade,
} from "./grades";
import { getMessages } from "./i18n";

describe("mountainbikelandGrade", () => {
  it.each([
    ["easy", "S0", "V1"],
    ["medium", "S1", "V2"],
    ["difficult", "S2", "V3"],
  ] as const)("shows %s as %s, on the same scale as Camptocamp's %s", (technique, label, camptocamp) => {
    const grade = mountainbikelandGrade(technique);
    expect(grade).toMatchObject({ label, original: technique });
    expect(grade.rank).toBe(mtbGrade(camptocamp)?.rank);
  });
});

describe("wanderlandGrade", () => {
  it("shows T1 for easy and T2 for medium, each under one grade", () => {
    const chips = (rank: number) =>
      gradeGroups("sac-hiking").flatMap(({ label, ranks }) => (ranks.includes(rank) ? [label] : []));
    expect(wanderlandGrade("easy")).toMatchObject({ label: "T1", original: "easy" });
    expect(wanderlandGrade("medium")).toMatchObject({ label: "T2", original: "medium" });
    expect(chips(wanderlandGrade("easy").rank)).toEqual(["T1"]);
    expect(chips(wanderlandGrade("medium").rank)).toEqual(["T2"]);
    expect(chips(hikingGrade("T3")?.rank ?? 0)).toEqual(["T3"]);
  });
});

describe("barrierFreeGrade", () => {
  it("is T1 whatever its level, which it keeps", () => {
    for (const level of ["easy", "medium", "difficult"] as const) {
      const grade = barrierFreeGrade(level);
      expect(grade).toMatchObject({ scale: "sac-hiking", label: "T1", rank: 1 });
      expect(barrierFreeLevel(grade.original)).toBe(level);
    }
    expect(["easy", "T1", "handicap", "handicap-"].map(barrierFreeLevel)).toEqual([null, null, null, null]);
  });
});

describe("snowshoeTrailGrade", () => {
  it.each([
    ["leicht", "WT1"],
    ["mittel", "WT2"],
    ["schwer", "WT3"],
  ] as const)("shows %s as %s, on the SAC's ranks", (original, label) => {
    expect(snowshoeTrailGrade(original)).toEqual({ ...sacSnowshoeGrade(label), original });
  });
});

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

describe("convertedFrom", () => {
  it.each([
    ["S0", "easy", { word: "easy" }],
    ["WT2", "mittel", { word: "medium" }],
    ["WT3", "schwer", { word: "difficult" }],
    ["WT2", "R2", { step: "R2" }],
    ["S4", "V5", { step: "V5" }],
  ])("gives what the source has for %s, %j", (label, original, from) => {
    expect(convertedFrom({ label, original })).toEqual(from);
  });

  it.each([
    ["WS+", "PD+"],
    ["WS", "WS"],
    ["T3", "T3"],
    ["WI4", "4"],
    ["easy", "easy"],
  ])("is null for %s, %j, which isn't converted", (label, original) => {
    expect(convertedFrom({ label, original })).toBeNull();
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

describe("grades already on the SAC's scales", () => {
  it("ranks ski grades like Camptocamp's and keeps the original", () => {
    expect(sacSkiGrade("WS+")).toEqual({ ...skiGrade("PD+"), original: "WS+" });
    expect(sacSkiGrade("L")).toMatchObject({ label: "L", rank: 1 });
  });

  it("ranks a snowshoe grade's steps between the grades", () => {
    const ranks = ["WT2", "WT2+", "WT3-", "WT3"].map((original) => sacSnowshoeGrade(original)?.rank);
    expect(ranks).toEqual([2, 2.25, 2.75, 3]);
    expect(sacSnowshoeGrade("WT3-")).toMatchObject({ label: "WT3-", original: "WT3-" });
  });

  it("returns null for an unknown grade", () => {
    expect(["PD", "", "X+"].map(sacSkiGrade)).toEqual([null, null, null]);
    expect(["WT7", "R3", ""].map(sacSnowshoeGrade)).toEqual([null, null, null]);
  });
});

describe("gradeGroups", () => {
  it("groups each SAC ski grade with its - and + steps", () => {
    const groups = gradeGroups("sac-ski");
    expect(groups.map((group) => group.label)).toEqual(["L", "WS", "ZS", "S", "SS", "AS", "EX"]);
    const ws = groups.find((group) => group.label === "WS");
    expect(ws?.ranks).toEqual(["PD-", "PD", "PD+"].map((original) => skiGrade(original)?.rank));
    expect(groups.at(-1)?.ranks).toEqual([skiGrade("ED4")?.rank]);
  });

  it("covers every ski rank once", () => {
    const ranks = gradeGroups("sac-ski").flatMap((group) => group.ranks);
    expect(new Set(ranks).size).toBe(ranks.length);
    for (const original of ["F-", "F", "AD+", "TD-", "ED", "ED+", "ED7"]) {
      expect(ranks).toContain(skiGrade(original)?.rank);
    }
  });

  it("lists WT1 to WT6 for snowshoe tours, WT1 to WT5 matching Camptocamp's R1 to R5", () => {
    const groups = gradeGroups("sac-snowshoe");
    expect(groups.map((group) => group.label)).toEqual(["WT1", "WT2", "WT3", "WT4", "WT5", "WT6"]);
    const groupsOf = (rank: number | undefined) =>
      groups.flatMap(({ label, ranks }) => (rank !== undefined && ranks.includes(rank) ? [label] : []));
    for (const original of ["R1", "R2", "R3", "R4", "R5"]) {
      const grade = snowshoeGrade(original);
      expect(groupsOf(grade?.rank)).toEqual([grade?.label]);
    }
    // "-" and "+" belong to their grade.
    expect(["WT3-", "WT3", "WT3+"].map((original) => groupsOf(sacSnowshoeGrade(original)?.rank))).toEqual([
      ["WT3"],
      ["WT3"],
      ["WT3"],
    ]);
  });
});

describe("the summer and climbing scales", () => {
  it.each([
    [hikingGrade, "T3", "sac-hiking", "T3"],
    [viaFerrataGrade, "K4", "via-ferrata", "K4"],
    [alpineGrade, "PD+", "sac-alpine", "WS+"],
    [alpineGrade, "ED4", "sac-alpine", "EX"],
    [rockGrade, "6a+", "french-rock", "6a+"],
    [rockGrade, "2", "french-rock", "2"],
    [iceGrade, "4+", "wi-ice", "WI4+"],
  ] as const)("reads %#: %s on %s as %s", (parse, original, scale, label) => {
    expect(parse(original)).toMatchObject({ scale, label, original });
  });

  it.each([
    [hikingGrade, ["T0", "T7", "t3", "WT2"]],
    [viaFerrataGrade, ["K0", "K7", "C"]],
    [alpineGrade, ["", "WS", "PD++"]],
    [rockGrade, ["1", "10a", "6d", "6a++", "6A"]],
    [iceGrade, ["8", "WI4", "4-"]],
  ] as const)("returns null for what isn't on the scale (%#)", (parse, originals) => {
    for (const original of originals) {
      expect(parse(original)).toBeNull();
    }
  });

  const ordered = (parse: (original: string) => Grade | null, originals: string[]) => {
    const ranks = originals.map((original) => parse(original)?.rank);
    expect(ranks.every((rank) => rank !== undefined)).toBe(true);
    expect(ranks).toEqual([...ranks].sort((a = 0, b = 0) => a - b));
    expect(new Set(ranks).size).toBe(ranks.length);
  };

  it("orders each scale from easy to hard", () => {
    ordered(hikingGrade, ["T1", "T2", "T3", "T4", "T5", "T6"]);
    ordered(viaFerrataGrade, ["K1", "K2", "K3", "K4", "K5", "K6"]);
    ordered(alpineGrade, ["F", "F+", "PD-", "PD", "AD+", "D", "TD-", "ED", "ED4"]);
    ordered(rockGrade, ["2", "3b", "4c", "5a", "5a+", "5b", "5c+", "6a", "6c+", "7a", "8b+", "9c+"]);
    ordered(iceGrade, ["2", "3", "3+", "4", "4+", "5", "6+", "7", "7+"]);
  });

  it("grades alpine tours like ski tours, on their own scale", () => {
    for (const original of ["F", "PD-", "AD+", "TD", "ED-", "ED6"]) {
      const { scale, ...alpine } = alpineGrade(original) ?? {};
      const { scale: skiScale, ...ski } = skiGrade(original) ?? {};
      expect([scale, skiScale]).toEqual(["sac-alpine", "sac-ski"]);
      expect(alpine).toEqual(ski);
    }
  });

  it.each([
    ["sac-hiking", hikingGrade, ["T1", "T2", "T3", "T4", "T5", "T6"], ["T1", "T2", "T3", "T4", "T5", "T6"]],
    ["via-ferrata", viaFerrataGrade, ["K1", "K3", "K6"], ["K1", "K2", "K3", "K4", "K5", "K6"]],
    [
      "sac-alpine",
      alpineGrade,
      ["F-", "PD", "AD+", "D-", "TD+", "ED", "ED7"],
      ["L", "WS", "ZS", "S", "SS", "AS", "EX"],
    ],
    [
      "french-rock",
      rockGrade,
      ["2", "3a", "4c+", "5b", "6a", "6c+", "7b", "8a+", "9c+"],
      ["2", "3", "4", "5", "6", "7", "8", "9"],
    ],
    ["wi-ice", iceGrade, ["2", "3+", "4", "5+", "6", "7+"], ["WI2", "WI3", "WI4", "WI5", "WI6", "WI7"]],
  ] as const)("groups %s so every grade falls in exactly one group", (scale, parse, originals, labels) => {
    const groups = gradeGroups(scale);
    expect(groups.map((group) => group.label)).toEqual(labels);
    for (const original of originals) {
      const rank = parse(original)?.rank ?? NaN;
      expect(groups.filter((group) => group.ranks.includes(rank))).toHaveLength(1);
    }
  });

  it("puts a rock grade in the group of its number", () => {
    const six = gradeGroups("french-rock").find((group) => group.label === "6");
    expect(six?.ranks).toEqual(["6a", "6a+", "6b", "6b+", "6c", "6c+"].map((original) => rockGrade(original)?.rank));
  });
});

describe("gradeIn", () => {
  it('has the letters the SAC uses in the language, with "-" and "+"', () => {
    const labels = ["L", "WS+", "ZS-", "S", "SS", "AS", "EX"];
    expect(labels.map((label) => gradeIn(getMessages("de"), label))).toEqual(labels);
    for (const locale of ["fr", "en"] as const) {
      expect(labels.map((label) => gradeIn(getMessages(locale), label))).toEqual([
        "F",
        "PD+",
        "AD-",
        "D",
        "TD",
        "ED",
        "EX",
      ]);
    }
    expect(labels.map((label) => gradeIn(getMessages("it"), label))).toEqual([
      "F",
      "PD+",
      "AD-",
      "D",
      "MD",
      "ED",
      "EX",
    ]);
  });

  it("leaves the other scales as they are", () => {
    for (const label of ["WT3-", "T2", "K4", "6a+", "WI5", "S2"]) {
      expect(gradeIn(getMessages("fr"), label)).toBe(label);
    }
  });
});

describe("crossCountryGrade", () => {
  it("has SchweizMobil's three levels, each with a place on the slider and a word in the language", () => {
    const grades = (["easy", "medium", "difficult"] as const).map(crossCountryGrade);
    expect(gradeGroups("cross-country")).toEqual(grades.map(({ label, rank }) => ({ label, ranks: [rank] })));
    const words = (locale: "de" | "fr") => grades.map(({ label }) => gradeIn(getMessages(locale), label));
    expect(words("de")).toEqual(["leicht", "mittel", "schwer"]);
    expect(words("fr")).toEqual(["facile", "moyen", "difficile"]);
  });
});

describe("cyclingGrade", () => {
  it("has SchweizMobil's three levels of fitness, on a scale of its own", () => {
    const grades = (["easy", "medium", "difficult"] as const).map(cyclingGrade);
    expect(gradeGroups("cycling")).toEqual(grades.map(({ label, rank }) => ({ label, ranks: [rank] })));
    expect(grades.map(({ label }) => gradeIn(getMessages("de"), label))).toEqual(["leicht", "mittel", "schwer"]);
  });
});

describe("mtbGrade", () => {
  it("reads Camptocamp's downhill grade on the singletrail scale, keeping the original", () => {
    expect(["V1", "V2", "V3", "V4", "V5"].map((original) => mtbGrade(original)?.label)).toEqual([
      "S0",
      "S1",
      "S2",
      "S3",
      "S4",
    ]);
    expect(mtbGrade("V3")).toEqual({ scale: "mtb-descent", label: "S2", original: "V3", rank: 3 });
  });

  it.each(["", "V0", "V6", "M2", "S2"])("returns null for %j", (original) => {
    expect(mtbGrade(original)).toBeNull();
  });

  it("has a chip for S0 to S5, with V5 in S4 only", () => {
    const chipsOf = (original: string) =>
      gradeGroups("mtb-descent")
        .filter((group) => group.ranks.includes(mtbGrade(original)?.rank ?? -1))
        .map((group) => group.label);
    expect(["V1", "V2", "V3", "V4", "V5"].map(chipsOf)).toEqual([["S0"], ["S1"], ["S2"], ["S3"], ["S4"]]);
  });
});

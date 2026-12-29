import { describe, expect, it } from "vitest";
import { alike, isNamedIn, isSpelling, mayMean, nameFor, sameName } from "./place-names";

describe("the rules for one place's names", () => {
  const rules = (a: string, b: string) => [
    ...[sameName({ name: a }, { name: b }) && "sameName", isSpelling(a, b) && "isSpelling"],
    ...[mayMean(a, { name: b }) && "mayMean", alike({ name: a }, { name: b }) && "alike"],
  ];

  it.each([
    ["Hohtürli", "Hohtürli / Dündepass", ["sameName", "isSpelling", "mayMean", "alike"]],
    ["Elm", "Elm, Station", ["sameName", false, "mayMean", "alike"]],
    ["Dents de Bertol", "Dents de Bertol, Südgipfel", ["sameName", false, "mayMean", "alike"]],
    ["Britanniahütte", "Britanniahütte SAC", [false, "isSpelling", "mayMean", "alike"]],
    ["Bahnhof Göschenen", "Bahnhof-Goschenen", [false, "isSpelling", "mayMean", "alike"]],
    ["Rothore", "Rothorn", [false, false, false, "alike"]],
    ["Murgsee", "Murgseehütte", [false, false, false, "alike"]],
    ["Säntis", "Kronberg", [false, false, false, false]],
  ])("compares «%s» with «%s»", (a, b, expected) => {
    expect(rules(a, b)).toEqual(expected);
    expect(rules(b, a)).toEqual(expected);
  });

  it("compares a place's other names too, and takes the one the source uses", () => {
    const pass = { name: "Pass dal Fuorn", otherNames: ["Ofenpass"] };
    expect(sameName(pass, { name: "Ofenpass" })).toBe(true);
    expect(alike({ name: "Ofenpas" }, pass)).toBe(true);
    expect(nameFor(pass, { name: "Ofenpas" })).toBe("Ofenpass");
    expect(nameFor(pass, { name: "Zernez" })).toBe("Pass dal Fuorn");
  });

  it("finds a place's name in a title as whole words only", () => {
    expect(isNamedIn("Sentiero del Monte Generoso", { name: "Monte Generoso / Calvagione" })).toBe(true);
    expect(isNamedIn("Rothornweg", { name: "Rothorn" })).toBe(false);
  });
});

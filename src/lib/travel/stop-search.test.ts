import { describe, expect, it } from "vitest";
import { findStops, stopIndex } from "./stop-search";

const stop = (id: string, name: string) => ({ id, name });
const INDEX = stopIndex([
  stop("8503000", "Zürich HB"),
  stop("8503006", "Zürich Oerlikon"),
  stop("8591123", "Zürich, Bellevue"),
  stop("8507000", "Bern"),
  stop("8507100", "Bern Wankdorf"),
  stop("8504100", "Bernex"),
  stop("8501008", "Genève"),
  stop("8509000", "Chur"),
]);
const names = (query: string) => findStops(INDEX, query).map((found) => found.name);

describe("findStops", () => {
  it("ignores case and accents, and puts the name itself first, then shorter names", () => {
    expect(names("bern")).toEqual(["Bern", "Bernex", "Bern Wankdorf"]);
    expect(names("geneve")).toEqual(["Genève"]);
    expect(names("ZURICH")).toEqual(["Zürich HB", "Zürich, Bellevue", "Zürich Oerlikon"]);
  });

  it("matches the start of every word typed, in any word of the name", () => {
    expect(names("zur hb")).toEqual(["Zürich HB"]);
    expect(names("oerl")).toEqual(["Zürich Oerlikon"]);
    expect(names("zürich, bell")).toEqual(["Zürich, Bellevue"]);
    expect(names("ber")).toEqual(["Bern", "Bernex", "Bern Wankdorf"]);
    expect(names("hur")).toEqual([]);
  });

  it("needs two letters, and gives at most eight stops", () => {
    expect(names("b")).toEqual([]);
    expect(names("  ")).toEqual([]);
    const many = stopIndex(Array.from({ length: 20 }, (_, i) => stop(String(8500000 + i), `Halt ${i}`)));
    expect(findStops(many, "halt")).toHaveLength(8);
  });
});

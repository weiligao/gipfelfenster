import { describe, expect, it } from "vitest";
import { isReversed, mentioned, titleEnds } from "./direction";

const LEUKERBAD = { id: 1, name: "Leukerbad / Loèche-les-Bains" };
const PASS = { id: 2, name: "Ferdenpass" };
const FERDEN = { id: 3, name: "Ferden" };
const ALL = [LEUKERBAD, PASS, FERDEN];

describe("mentioned", () => {
  it("has the waypoints by first mention, whatever the accents, and leaves out the others", () => {
    const text = "De Ferden, monter au Ferdenpass (2822 m), puis descendre à Loeche-les-Bains. Ferden est en bas.";
    expect(mentioned(text.replace("Loeche", "Loèche"), ALL)).toEqual([3, 2, 1]);
    expect(mentioned("Depuis Ferden", ALL)).toEqual([3]);
  });

  it("finds a place by its distinctive word, not by one that many names share", () => {
    const hut = { id: 4, name: "Cabane des Vignettes CAS" };
    expect(mentioned("Des Vignettes, suivre le glacier", [hut])).toEqual([4]);
    expect(mentioned("De la cabane, suivre le glacier", [hut])).toEqual([]);
  });
});

describe("titleEnds", () => {
  it("reads where a tour goes from and to", () => {
    const ends = { from: [3], to: [1] };
    expect(titleEnds("Traversée Ferden >> Loèche-les-Bains", ALL)).toEqual(ends);
    expect(titleEnds("Ferden → Leukerbad", ALL)).toEqual(ends);
    expect(titleEnds("Von Ferden nach Leukerbad", ALL)).toEqual(ends);
    expect(titleEnds("En traversée de Ferden à Leukerbad", ALL)).toEqual(ends);
  });

  it("is null when the title doesn't name both", () => {
    expect(titleEnds("Voie normale", ALL)).toBeNull();
    expect(titleEnds("Ferden >> Kandersteg", ALL)).toBeNull();
    // A dash also stands between places in no order.
    expect(titleEnds("Ferden - Leukerbad", ALL)).toBeNull();
  });
});

describe("isReversed", () => {
  it("tells only when all steps go the same way", () => {
    expect(isReversed([1, 2])).toBe(false);
    expect(isReversed([-2, 0, -1])).toBe(true);
    expect(isReversed([3, -2])).toBeNull();
    expect(isReversed([0])).toBeNull();
    expect(isReversed([])).toBeNull();
  });
});

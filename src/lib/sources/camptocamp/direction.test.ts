import { describe, expect, it } from "vitest";
import {
  againstBearing,
  comesBack,
  dashEnds,
  isReversed,
  mentioned,
  titleBearing,
  titleChain,
  titleEnds,
} from "./direction";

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

describe("comesBack", () => {
  it("finds the start at the end of the text, or words for it", () => {
    expect(comesBack("Du col, descendre au mieux. Retour à Ferret par le Ban Darrey.", "Ferret")).toBe(true);
    expect(comesBack("Descendre le couloir et rejoindre l'itinéraire de montée par la route.", "Lessoc")).toBe(true);
    expect(comesBack("Scendere sino al parcheggio, punto di partenza.", "Sur Gonda (Julier)")).toBe(true);
    expect(comesBack("Discesa come via di salita.", "Saint Moritz")).toBe(true);
  });

  it("doesn't take the start where the text begins, or a link, for its end", () => {
    const way = "Suivre la crête jusqu'au sommet, puis descendre la combe. ".repeat(8);
    expect(comesBack(`Depuis Splügen, monter. ${way}On rejoint le village de Medels.`, "Splügen")).toBe(false);
    expect(comesBack(`${way}[[routes/1/fr/ferret|]]`, "Ferret")).toBe(false);
    expect(comesBack("", "Ferret")).toBe(false);
  });

  it("doesn't take the place a start is near for the start", () => {
    const text = "Le sentier arrive à Brienz. Retour par le train d'Interlaken.";
    expect(comesBack(text, "Niederried bei Interlaken")).toBe(false);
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

  it("has only one of them where the other isn't a waypoint", () => {
    expect(titleEnds("Ferden >> Kandersteg", ALL)).toEqual({ from: [3], to: [] });
    expect(titleEnds("Kandersteg >> Ferdenpass >> Leukerbad", ALL)).toEqual({ from: [], to: [1] });
  });

  it("reads a start named after the arrow, and leaves out what lies on the way", () => {
    expect(titleEnds("Traversée N >> S - depuis Ferden", ALL)).toEqual({ from: [3], to: [] });
    expect(titleEnds("Traversée E → W, de Ferden à Kandersteg", ALL)).toEqual({ from: [3], to: [] });
    expect(titleEnds("Traversée W > S, de Ferden à Leukerbad", ALL)).toEqual({ from: [3], to: [1] });
    const hut = { id: 4, name: "Medel Camona" };
    expect(titleEnds("De Fuorns à la Camona da Medel", [hut])).toEqual({ from: [], to: [4] });
    expect(titleEnds("Arête W par Ferden >> Face E", ALL)).toBeNull();
    expect(titleEnds("Leukerbad >> Kandersteg via Ferden", ALL)).toEqual({ from: [1], to: [] });
  });

  it("is null when the title doesn't say it", () => {
    expect(titleEnds("Voie normale", ALL)).toBeNull();
    expect(titleEnds("Kandersteg >> Adelboden", ALL)).toBeNull();
    // A dash also stands between places in no order.
    expect(titleEnds("Ferden - Leukerbad", ALL)).toBeNull();
  });
});

describe("titleEnds, around compass directions and commas", () => {
  it("skips the directions, and stops at the comma", () => {
    expect(titleEnds("W >> E - Ferden >> Leukerbad", ALL)).toEqual({ from: [3], to: [1] });
    expect(titleEnds("Traversée E > W de Ferden à Leukerbad", ALL)).toEqual({ from: [3], to: [1] });
    expect(titleEnds("De la Lonza à la Dala, traversée Ferden - Leukerbad", ALL)).toBeNull();
    expect(titleEnds("Kandersteg > Ferden - De la vallée de la Kander au Lötschental", ALL)).toEqual({
      from: [],
      to: [3],
    });
  });
});

describe("againstBearing", () => {
  const [west, east] = [
    { lon: 8, lat: 46.5 },
    { lon: 8.1, lat: 46.51 },
  ];

  it("tells which way the ends lie, and whether more along the direction than across it", () => {
    const [toWest, toSouth] = [
      { east: -2, north: 0 },
      { east: 0, north: -2 },
    ];
    expect(againstBearing(toWest, west, east)).toEqual({ against: true, clear: true });
    expect(againstBearing(toWest, east, west)).toEqual({ against: false, clear: true });
    expect(againstBearing(toSouth, west, east)).toEqual({ against: true, clear: false });
    expect(againstBearing(toWest, west, west)).toBeNull();
  });
});

describe("dashEnds", () => {
  it("has the first and the last place, and leaves an end open that isn't a waypoint", () => {
    expect(dashEnds("Traversée Ferden - Ferdenpass - Leukerbad, balcon nord", ALL)).toEqual({ from: [3], to: [1] });
    expect(dashEnds("Traversée Leukerbad - Ferden - Kippel", ALL)).toEqual({ from: [1], to: [] });
  });

  it("doesn't split a name, and reads a start named after the dash", () => {
    expect(dashEnds("Ferden-Leukerbad", ALL)).toBeNull();
    expect(dashEnds("Face E - depuis Ferden, descente sur Leukerbad", ALL)).toEqual({ from: [3], to: [] });
  });
});

describe("titleBearing", () => {
  it("reads which way a tour goes by the compass", () => {
    expect(titleBearing("Sens E → W")).toEqual({ east: -2, north: 0 });
    expect(titleBearing("Traversée SE → NW")).toEqual({ east: -2, north: 2 });
    expect(titleBearing("Traversée N >> S - depuis San Bernardino")).toEqual({ east: 0, north: -2 });
    expect(titleBearing("Ferden >> Leukerbad")).toBeNull();
    expect(titleBearing("Traversée arête SW - arête E")).toBeNull();
  });
});

describe("titleChain", () => {
  it("has the places between arrows in their order, without those that name none or several", () => {
    const hut = { id: 4, name: "Lötschenpasshütte" };
    expect(titleChain("Leukerbad >> Lötschenpasshütte >> Ferden", [...ALL, hut]).chain).toEqual([1, 4, 3]);
    expect(titleChain("Leukerbad >> Gitzifurgge >> Ferden", ALL).chain).toEqual([1, 3]);
    expect(titleChain("Gemmi >> Leukerbad >> Ferden", ALL)).toEqual({
      chain: [1, 3],
      startsAtFirst: false,
      endsAtLast: true,
    });
    expect(titleChain("Leukerbad - Ferden", ALL).chain).toEqual([]);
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

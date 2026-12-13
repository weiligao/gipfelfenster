import { describe, expect, it } from "vitest";
import { decodeTravelRow, encodeTravelRow } from "./rows";

describe("travel rows", () => {
  it("encode and decode to the same journeys", () => {
    const row = new Map([
      [
        "8503000",
        [
          { departure: 360, arrival: 480 },
          { departure: 390, arrival: 500 },
        ],
      ],
      ["8574200", [{ departure: 1380, arrival: 1500 }]], // arrives past midnight
      ["8509068", []],
    ]);
    expect(decodeTravelRow(encodeTravelRow(row))).toEqual(row);
  });

  it("round-trips an empty row", () => {
    expect(decodeTravelRow(encodeTravelRow(new Map()))).toEqual(new Map());
  });

  it("decodes a row stored at an offset inside a larger buffer", () => {
    const encoded = encodeTravelRow(new Map([["8503000", [{ departure: 360, arrival: 480 }]]]));
    const buffer = new Uint8Array(encoded.length + 7);
    buffer.set(encoded, 7);
    expect(decodeTravelRow(buffer.subarray(7))).toEqual(new Map([["8503000", [{ departure: 360, arrival: 480 }]]]));
  });

  it("refuses a stop number that isn't numeric", () => {
    expect(() => encodeTravelRow(new Map([["ch:1:sloid:3000", []]]))).toThrow("not numeric");
  });

  it("refuses times that don't fit, instead of wrapping them", () => {
    expect(() => encodeTravelRow(new Map([["8503000", [{ departure: 70000, arrival: 70100 }]]]))).toThrow(
      "not in whole minutes",
    );
    expect(() => encodeTravelRow(new Map([["8503000", [{ departure: -5, arrival: 10 }]]]))).toThrow();
    expect(() => encodeTravelRow(new Map([["8503000", [{ departure: 1.5, arrival: 10 }]]]))).toThrow();
  });

  it("refuses an unknown format", () => {
    expect(() => decodeTravelRow(new Uint8Array([9, 0, 0, 0, 0]))).toThrow("format 9");
  });
});

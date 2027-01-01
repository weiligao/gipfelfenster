import { describe, expect, it } from "vitest";
import { decodeTravelRow, encodeTravelRow, type TravelRow } from "./rows";

const ROW: TravelRow = new Map([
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

describe.each([1, 2, 3] as const)("travel rows in format %i", (format) => {
  it("encode and decode to the same journeys", () => {
    expect(decodeTravelRow(encodeTravelRow(ROW, format))).toEqual(ROW);
  });

  it("round-trips an empty row", () => {
    expect(decodeTravelRow(encodeTravelRow(new Map(), format))).toEqual(new Map());
  });

  it("decodes a row stored at an offset inside a larger buffer", () => {
    const encoded = encodeTravelRow(ROW, format);
    const buffer = new Uint8Array(encoded.length + 7);
    buffer.set(encoded, 7);
    expect(decodeTravelRow(buffer.subarray(7))).toEqual(ROW);
  });

  it("refuses a stop number that isn't numeric", () => {
    expect(() => encodeTravelRow(new Map([["ch:1:sloid:3000", []]]), format)).toThrow("not numeric");
  });

  it("refuses times that don't fit, instead of wrapping them", () => {
    const row = (departure: number) => new Map([["8503000", [{ departure, arrival: 10 }]]]);
    expect(() => encodeTravelRow(row(70000), format)).toThrow("not in whole minutes");
    expect(() => encodeTravelRow(row(1.5), format)).toThrow("not in whole minutes");
  });
});

describe("travel rows in format 3", () => {
  it("keeps what the timetable says about bikes", () => {
    const row: TravelRow = new Map([
      [
        "8503000",
        [
          { departure: 360, arrival: 480, bike: 5 },
          { departure: 390, arrival: 500 },
        ],
      ],
    ]);
    expect(decodeTravelRow(encodeTravelRow(row, 3))).toEqual(row);
  });
});

describe("travel rows in format 2", () => {
  it("is stored byte for byte as documented", () => {
    // 2; one stop; stop 8503000; two journeys; 360 and 480; then +30 and +20, zigzag-coded.
    const row = new Map([["8503000", ROW.get("8503000") ?? []]]);
    expect([...encodeTravelRow(row, 2)]).toEqual([2, 1, 0xd8, 0xfd, 0x86, 0x04, 2, 0xd0, 0x05, 0xc0, 0x07, 60, 40]);
  });

  it("keeps times just before midnight, which format 1 refuses", () => {
    const row = new Map([["8502624", [{ departure: -2, arrival: 475 }]]]);
    expect(decodeTravelRow(encodeTravelRow(row, 2))).toEqual(row);
    expect(() => encodeTravelRow(row, 1)).toThrow("not in whole minutes");
  });

  it("keeps journeys in their order, even where times go back", () => {
    const row = new Map([
      [
        "8503000",
        [
          { departure: 600, arrival: 700 },
          { departure: 500, arrival: 650 },
        ],
      ],
    ]);
    expect(decodeTravelRow(encodeTravelRow(row, 2))).toEqual(row);
  });

  it("is about half the size of format 1 for typical journeys", () => {
    const journeys = Array.from({ length: 30 }, (_, i) => ({ departure: 240 + 30 * i, arrival: 380 + 30 * i }));
    const row = new Map(Array.from({ length: 50 }, (_, i) => [String(8500000 + 37 * i), journeys]));
    expect(encodeTravelRow(row, 2).length).toBeLessThan(encodeTravelRow(row, 1).length * 0.55);
  });

  it("refuses a row that ends in the middle of a number", () => {
    const encoded = encodeTravelRow(ROW, 2);
    expect(() => decodeTravelRow(encoded.subarray(0, encoded.length - 1))).toThrow("ends in the middle");
  });
});

it("refuses an unknown format", () => {
  expect(() => decodeTravelRow(new Uint8Array([9, 0, 0, 0, 0]))).toThrow("format 9");
});

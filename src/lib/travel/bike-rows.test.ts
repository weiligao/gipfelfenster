import { describe, expect, it } from "vitest";
import { decodeBikeRow, encodeBikeRow } from "./bike-rows";
import { encodeTravelRow, type TravelRow } from "./rows";

const NORMAL: TravelRow = new Map([
  [
    "8501003",
    [
      { departure: 360, arrival: 480 },
      { departure: 390, arrival: 500 },
      { departure: 420, arrival: 540 },
    ],
  ],
  ["8503000", [{ departure: 300, arrival: 330 }]],
  ["8509068", [{ departure: 300, arrival: 400 }]],
]);

describe("rows with a bike", () => {
  it("decode to the same journeys and notes, next to the normal row", () => {
    const row: TravelRow = new Map([
      // The same times as without a bike, with notes in runs.
      [
        "8501003",
        [
          { departure: 360, arrival: 480, notes: 4 },
          { departure: 390, arrival: 500, notes: 4 },
          { departure: 420, arrival: 540 },
        ],
      ],
      // Another journey, from just before midnight.
      ["8503000", [{ departure: -5, arrival: 345, notes: 3 }]],
      // Reached only with a bike: a stop of no normal row.
      ["8574200", [{ departure: 600, arrival: 700 }]],
    ]);
    const decoded = decodeBikeRow(encodeBikeRow(row, NORMAL), NORMAL);
    // 8509068 has no journey with a bike, so it is missing and doesn't fall back to the normal one.
    expect(decoded).toStrictEqual(row);
  });

  it("leaves out stops without a journey", () => {
    expect(decodeBikeRow(encodeBikeRow(new Map([["8503000", []]]), NORMAL), NORMAL)).toEqual(new Map());
  });

  it("is stored byte for byte as documented", () => {
    const same = new Map([["8503000", [{ departure: 300, arrival: 330, notes: 2 }]]]);
    // 3; one stop; stop 8503000; same journeys; the rest of them with notes 2.
    expect([...encodeBikeRow(same, NORMAL)]).toEqual([3, 1, 0xd8, 0xfd, 0x86, 0x04, 0, 2]);
  });

  it("refuses another format, or a normal row that it doesn't belong to", () => {
    expect(() => decodeBikeRow(encodeTravelRow(NORMAL), NORMAL)).toThrow("format 2");
    const bytes = encodeBikeRow(NORMAL, NORMAL);
    expect(() => decodeBikeRow(bytes, new Map())).toThrow("stop 8501003");
  });
});

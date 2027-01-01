import { describe, expect, it } from "vitest";
import { buildTimetable, type Connection } from "@/lib/travel/timetable";
import { dayInputHash, originInputHash, type DayInputs } from "./inputs";

const connections: Connection[] = [
  { from: 0, to: 1, departure: 360, arrival: 400, trip: 0 },
  { from: 1, to: 2, departure: 405, arrival: 430, trip: 0 },
];

const inputs = (changes: Partial<DayInputs> = {}): DayInputs => ({
  timetable: buildTimetable({ stopCount: 3, connections, footpaths: [{ from: 1, to: 2, minutes: 4 }] }),
  bikeTimetable: buildTimetable({ stopCount: 3, connections }),
  stops: ["8503000", "8501003", "8501002"],
  trailheads: ["8501002", "8501003"],
  onTheWay: [],
  bikeStops: [],
  settings: { algorithm: 1 },
  ...changes,
});

describe("dayInputHash", () => {
  it("is the same for the same inputs, whatever the trailheads' order", () => {
    expect(dayInputHash(inputs())).toBe(dayInputHash(inputs({ trailheads: ["8501003", "8501002"] })));
  });

  it("changes with the timetable, the stops, the trailheads and the settings", () => {
    const later = connections.map((c, i) => (i === 1 ? { ...c, arrival: c.arrival + 1 } : c));
    const variants = [
      inputs({ timetable: buildTimetable({ stopCount: 3, connections: later }) }),
      inputs({ timetable: buildTimetable({ stopCount: 3, connections }) }),
      inputs({ stops: ["8503000", "8501002", "8501003"] }),
      inputs({ trailheads: ["8501002"] }),
      inputs({ onTheWay: ["8503000"] }),
      inputs({ settings: { algorithm: 2 } }),
      inputs({ bikeStops: ["8501002"] }),
      inputs({ bikeTimetable: buildTimetable({ stopCount: 3, connections: later }) }),
      inputs({
        bikeTimetable: buildTimetable({ stopCount: 3, connections: connections.map((c) => ({ ...c, notes: 4 })) }),
      }),
    ];
    const hashes = new Set([dayInputHash(inputs()), ...variants.map(dayInputHash)]);
    expect(hashes.size).toBe(variants.length + 1);
  });
});

describe("originInputHash", () => {
  it("differs per origin", () => {
    const day = dayInputHash(inputs());
    expect(originInputHash(day, "8503000")).not.toBe(originInputHash(day, "8507000"));
    expect(originInputHash(day, "8503000")).toBe(originInputHash(day, "8503000"));
  });
});

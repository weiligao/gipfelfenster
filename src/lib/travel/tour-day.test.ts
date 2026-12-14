import { describe, expect, it } from "vitest";
import { planTourDay, type TravelDay } from "./tour-day";

const A = { id: "8501002", name: "Oberalppass" };
const B = { id: "8501003", name: "Andermatt" };
const limits = { earliestDeparture: 6 * 60, homeBy: 21 * 60 };
const times = { minutes: 300, ascentShare: 0.6 };

// To Oberalppass by 08:30, to Andermatt by 08:00; home from Andermatt at 15:00 or 17:00,
// from Oberalppass only at 13:00.
const travel: TravelDay = {
  out: new Map([
    [A.id, [{ departure: 6 * 60, arrival: 8 * 60 + 30 }]],
    [B.id, [{ departure: 6 * 60, arrival: 8 * 60 }]],
  ]),
  back: new Map([
    [A.id, [{ departure: 13 * 60, arrival: 15 * 60 + 30 }]],
    [
      B.id,
      [
        { departure: 15 * 60, arrival: 17 * 60 },
        { departure: 17 * 60, arrival: 19 * 60 },
      ],
    ],
  ]),
};

describe("planTourDay", () => {
  it("goes out and back from the same stop on a round trip", () => {
    const day = planTourDay({ routeType: "round-trip", accessPoints: [{ stops: [B] }] }, travel, times, limits);
    expect(day).toMatchObject({ startStop: B, endStop: B, back: 13 * 60 + 10 });
    expect(day?.home).toEqual({ journey: { departure: 15 * 60, arrival: 17 * 60 }, laterOptions: 1 });
  });

  it("tries a traverse in both directions and keeps the one home earliest", () => {
    // Oberalppass → Andermatt: back 13:40, home 17:00. Andermatt → Oberalppass: back
    // 13:10, the 13:00 is gone, so no way home.
    const day = planTourDay(
      { routeType: "traverse", accessPoints: [{ stops: [B] }, { stops: [A] }] },
      travel,
      times,
      limits,
    );
    expect(day).toMatchObject({ startStop: A, endStop: B, start: 8 * 60 + 40 });
    expect(day?.home?.journey.arrival).toBe(17 * 60);
  });

  it("never pairs an access point with itself on a traverse", () => {
    const day = planTourDay({ routeType: "traverse", accessPoints: [{ stops: [A, B] }] }, travel, times, limits);
    expect(day).toBeNull();
  });

  it("plans only the way there without a duration", () => {
    const day = planTourDay({ routeType: "round-trip", accessPoints: [{ stops: [A] }] }, travel, null, limits);
    expect(day).toMatchObject({ startStop: A, start: 8 * 60 + 40, home: null });
  });

  it("is null when no stop of the tour can be reached", () => {
    const far = { id: "8509999", name: "Nirgends" };
    expect(
      planTourDay({ routeType: "round-trip", accessPoints: [{ stops: [far] }] }, travel, times, limits),
    ).toBeNull();
  });
});

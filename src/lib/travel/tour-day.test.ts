import { describe, expect, it } from "vitest";
import { tourTravel, type TravelDay } from "./tour-day";

const A = { id: "8501002", name: "Oberalppass" };
const B = { id: "8501003", name: "Andermatt" };
const h = (hours: number, minutes = 0) => hours * 60 + minutes;

const travel: TravelDay = {
  out: new Map([
    // To Andermatt: 2 h at 06:00, 3 h at 05:00 (night-time detour), 1:30 h arriving 12:30 (too late).
    [
      B.id,
      [
        { departure: h(5), arrival: h(8) },
        { departure: h(6), arrival: h(8) },
        { departure: h(11), arrival: h(12, 30) },
      ],
    ],
    [A.id, [{ departure: h(6), arrival: h(8, 30) }]],
  ]),
  back: new Map([
    // From Andermatt: 2 h at 11:00 (too early), 2:30 h at 15:00, 2 h at 18:00.
    [
      B.id,
      [
        { departure: h(11), arrival: h(13) },
        { departure: h(15), arrival: h(17, 30) },
        { departure: h(18), arrival: h(20) },
      ],
    ],
    [A.id, [{ departure: h(13), arrival: h(16) }]],
  ]),
};

describe("tourTravel", () => {
  it("adds the shortest way there by noon to the shortest way back from noon", () => {
    const result = tourTravel({ routeType: "round-trip", accessPoints: [{ stops: [B] }] }, travel);
    expect(result).toEqual({
      startStop: B,
      endStop: B,
      minutes: 120 + 120,
      // At 06:00, not the 05:00 that waits to arrive at the same time.
      out: { departure: h(6), arrival: h(8) },
      back: { departure: h(18), arrival: h(20) },
      firstArrival: h(8),
      lastDeparture: h(18),
    });
  });

  it("takes the earliest of equally short ways there and the latest of equally short ways back", () => {
    const same = (hours: number[]) => hours.map((hour) => ({ departure: h(hour), arrival: h(hour, 30) }));
    const result = tourTravel(
      { routeType: "round-trip", accessPoints: [{ stops: [B] }] },
      { out: new Map([[B.id, same([7, 6, 9])]]), back: new Map([[B.id, same([16, 19, 14])]]) },
    );
    expect(result).toMatchObject({
      out: { departure: h(6), arrival: h(6, 30) },
      back: { departure: h(19), arrival: h(19, 30) },
    });
  });

  it("ignores a fast connection that arrives after noon or leaves before noon", () => {
    const late = new Map([[B.id, [{ departure: h(11), arrival: h(12, 30) }]]]);
    expect(
      tourTravel({ routeType: "round-trip", accessPoints: [{ stops: [B] }] }, { ...travel, out: late }),
    ).toBeNull();
    const early = new Map([[B.id, [{ departure: h(11), arrival: h(13) }]]]);
    expect(
      tourTravel({ routeType: "round-trip", accessPoints: [{ stops: [B] }] }, { ...travel, back: early }),
    ).toBeNull();
  });

  it("tries a traverse in both directions and keeps the shorter travel", () => {
    // A → B: 2:30 h there, 2 h back. B → A: 2 h there, 3 h back.
    const result = tourTravel({ routeType: "traverse", accessPoints: [{ stops: [B] }, { stops: [A] }] }, travel);
    expect(result).toMatchObject({ startStop: A, endStop: B, minutes: 150 + 120 });
  });

  it("never pairs an access point with itself on a traverse", () => {
    expect(tourTravel({ routeType: "traverse", accessPoints: [{ stops: [A, B] }] }, travel)).toBeNull();
  });

  it("is null for a stop without connections", () => {
    const tour = { routeType: "round-trip" as const, accessPoints: [{ stops: [{ id: "1", name: "Nowhere" }] }] };
    expect(tourTravel(tour, travel)).toBeNull();
  });
});

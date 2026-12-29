import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import { tourTravel as tourTravelWith, type TourAccess, type TravelDay } from "./tour-day";

const A = { id: "8501002", name: "Oberalppass" };
const B = { id: "8501003", name: "Andermatt" };
const h = (hours: number, minutes = 0) => hours * 60 + minutes;
/** Near Andermatt: sunset at about 21:22 on the summer date below, 16:38 on the winter one. */
const AT = { lon: 8.6, lat: 46.64 };
const RULES = ACTIVITY_PROFILES.skitouring.travel;
type Access = Omit<TourAccess, "waypointOrder"> & Partial<TourAccess>;
const tourTravel = (tour: Access, travel: TravelDay) => tourTravelWith({ waypointOrder: null, ...tour }, travel, RULES);

const travel: TravelDay = {
  date: "2027-06-21",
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
    // From Andermatt: 2 h at 13:00 (too early), 2:30 h at 15:00, 2 h at 18:00.
    [
      B.id,
      [
        { departure: h(13), arrival: h(15) },
        { departure: h(15), arrival: h(17, 30) },
        { departure: h(18), arrival: h(20) },
      ],
    ],
    [A.id, [{ departure: h(14), arrival: h(17) }]],
  ]),
};

describe("tourTravel", () => {
  it("adds the shortest way there by 12:00 to the shortest way back from 14:00", () => {
    const result = tourTravel(
      { routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops: [B] }] },
      travel,
    );
    expect(result).toEqual({
      startStop: B,
      endStop: B,
      minutes: 120 + 120,
      // At 06:00, not the 05:00 that waits to arrive at the same time.
      out: { departure: h(6), arrival: h(8) },
      back: { departure: h(18), arrival: h(20) },
      // Nothing arrives before 08:00 or leaves after 18:00 within the bounds.
      earlierOut: 0,
      laterBack: 0,
    });
  });

  it("counts the slower connections arriving earlier there and leaving later back", () => {
    const result = tourTravel(
      { routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops: [B] }] },
      {
        ...travel,
        out: new Map([
          [
            B.id,
            [
              { departure: h(5), arrival: h(7, 30) },
              { departure: h(6), arrival: h(7, 50) },
              { departure: h(8), arrival: h(9, 30) },
            ],
          ],
        ]),
        back: new Map([
          [
            B.id,
            [
              { departure: h(15), arrival: h(16, 30) },
              { departure: h(17), arrival: h(19) },
              { departure: h(19), arrival: h(21) },
              // After twilight (about 21:52): doesn't count.
              { departure: h(22), arrival: h(23, 59) },
            ],
          ],
        ]),
      },
    );
    expect(result).toMatchObject({
      out: { departure: h(8), arrival: h(9, 30) },
      earlierOut: 2,
      back: { departure: h(15), arrival: h(16, 30) },
      laterBack: 2,
    });
  });

  it("takes the earliest of equally short ways there and the latest of equally short ways back", () => {
    const same = (hours: number[]) => hours.map((hour) => ({ departure: h(hour), arrival: h(hour, 30) }));
    const result = tourTravel(
      { routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops: [B] }] },
      { ...travel, out: new Map([[B.id, same([7, 6, 9])]]), back: new Map([[B.id, same([16, 19, 14])]]) },
    );
    expect(result).toMatchObject({
      out: { departure: h(6), arrival: h(6, 30) },
      back: { departure: h(19), arrival: h(19, 30) },
    });
  });

  it("ignores a fast connection that arrives after 12:00 or leaves before 14:00", () => {
    const late = new Map([[B.id, [{ departure: h(11), arrival: h(12, 30) }]]]);
    expect(
      tourTravel(
        { routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops: [B] }] },
        { ...travel, out: late },
      ),
    ).toBeNull();
    const early = new Map([[B.id, [{ departure: h(13, 59), arrival: h(15) }]]]);
    expect(
      tourTravel(
        { routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops: [B] }] },
        { ...travel, back: early },
      ),
    ).toBeNull();
  });

  it("goes the way the waypoints are listed, also when the other way is shorter", () => {
    const tour = (from: typeof A, to: typeof A): Access => ({
      routeType: "traverse",
      oneWay: false,
      waypointOrder: [1, 2],
      accessPoints: [
        { position: AT, stops: [from] },
        { position: AT, stops: [to] },
      ],
    });
    // The shorter way is A to B (see below).
    expect(tourTravel(tour(B, A), travel)).toMatchObject({ startStop: B, endStop: A });
    expect(tourTravel(tour(A, B), travel)).toMatchObject({ startStop: A, endStop: B });
  });

  it("tries a traverse in both directions and keeps the shorter travel, where it isn't known which way it goes", () => {
    // A → B: 2:30 h there, 2 h back. B → A: 2 h there, 3 h back.
    const result = tourTravel(
      {
        routeType: "traverse",
        oneWay: false,
        accessPoints: [
          { position: AT, stops: [B] },
          { position: AT, stops: [A] },
        ],
      },
      travel,
    );
    expect(result).toMatchObject({ startStop: A, endStop: B, minutes: 150 + 120 });
  });

  it("goes only from the first access point to the last on a one-way traverse", () => {
    const tour = (from: typeof A, to: typeof A): Access => ({
      routeType: "traverse",
      oneWay: true,
      accessPoints: [
        { position: AT, stops: [from] },
        { position: AT, stops: [to] },
      ],
    });
    // The shorter way is A to B (see above): not taken when the route goes from B to A.
    expect(tourTravel(tour(B, A), travel)).toMatchObject({ startStop: B, endStop: A });
    expect(tourTravel(tour(A, B), travel)).toMatchObject({ startStop: A, endStop: B });
  });

  it("goes from the first access point to the last, and from one between only where those have no connection", () => {
    const C = { id: "8501004", name: "Göschenen" };
    const tour: Access = {
      routeType: "traverse",
      oneWay: false,
      waypointOrder: [1, 2, 3],
      accessPoints: [A, C, B].map((stop) => ({ position: AT, stops: [stop] })),
    };
    const fast = {
      ...travel,
      out: new Map([...travel.out, [C.id, [{ departure: h(8), arrival: h(8, 30) }]]]),
      back: new Map([...travel.back, [C.id, [{ departure: h(16), arrival: h(16, 30) }]]]),
    };
    expect(tourTravel(tour, fast)).toMatchObject({ startStop: A, endStop: B });
    const notToA = { ...fast, out: new Map([...fast.out, [A.id, []]]) };
    expect(tourTravel(tour, notToA)).toMatchObject({ startStop: C, endStop: B });
  });

  it("is null when only one end has a stop, or the other isn't known", () => {
    const stop = { position: AT, stops: [B] };
    const hut = { position: AT, stops: [] };
    for (const accessPoints of [[stop, hut], [hut, stop], [stop], [hut, hut]]) {
      expect(tourTravel({ routeType: "traverse", oneWay: true, accessPoints }, travel)).toBeNull();
      expect(tourTravel({ routeType: "traverse", oneWay: false, accessPoints }, travel)).toBeNull();
    }
    expect(tourTravel({ routeType: "round-trip", oneWay: false, accessPoints: [] }, travel)).toBeNull();
  });

  it("counts the way back only until 30 minutes after sunset at the end", () => {
    // 16:38 sunset in winter: 17:08 is the last departure that counts.
    const winter = { ...travel, date: "2026-12-14" };
    const back = (departure: number, length: number) => ({ departure, arrival: departure + length });
    const result = tourTravel(
      { routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops: [B] }] },
      { ...winter, back: new Map([[B.id, [back(h(15), 150), back(h(17, 8), 120), back(h(17, 9), 60)]]]) },
    );
    // The 1 h connection at 17:09 leaves after twilight; the 2 h one at 17:08 still counts.
    expect(result?.back).toEqual(back(h(17, 8), 120));
  });

  it("uses the sunset where a traverse ends", () => {
    // Geneva's sunset is about 12 minutes later than Andermatt's: 16:50 on 14 December.
    const winter = { ...travel, date: "2026-12-14" };
    const geneva = { lon: 6.14, lat: 46.2 };
    const late = new Map([[A.id, [{ departure: h(17, 15), arrival: h(19) }]]]);
    const tour = (end: typeof geneva): Access => ({
      routeType: "traverse",
      oneWay: false,
      accessPoints: [
        { position: AT, stops: [B] },
        { position: end, stops: [A] },
      ],
    });
    expect(tourTravel(tour(geneva), { ...winter, back: late })).toMatchObject({ endStop: A });
    expect(tourTravel(tour(AT), { ...winter, back: late })).toBeNull();
  });

  it("is null without a way back before twilight", () => {
    const winter = { ...travel, date: "2026-12-14", back: new Map([[B.id, [{ departure: h(18), arrival: h(20) }]]]) };
    expect(
      tourTravel({ routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops: [B] }] }, winter),
    ).toBeNull();
  });

  it("goes to the next stop only where the nearest has no connection then, there and back on their own", () => {
    const stops = [A, B];
    const tour: Access = { routeType: "round-trip", oneWay: false, accessPoints: [{ position: AT, stops }] };
    // Andermatt is faster, but Oberalppass is nearer.
    expect(tourTravel(tour, travel)).toMatchObject({ startStop: A, endStop: A });
    // Guarda, Pitschen (December 2026): one can get off there, but not on.
    const onlyThere = { ...travel, back: new Map([[B.id, travel.back.get(B.id) ?? []]]) };
    expect(tourTravel(tour, onlyThere)).toMatchObject({ startStop: A, endStop: B, minutes: 150 + 120 });
    const tooLate = { ...travel, out: new Map([...travel.out, [A.id, [{ departure: h(10), arrival: h(12, 5) }]]]) };
    expect(tourTravel(tour, tooLate)).toMatchObject({ startStop: B, endStop: A });
  });

  it("is null for a stop without connections", () => {
    const tour = {
      routeType: "round-trip" as const,
      oneWay: false,
      accessPoints: [{ position: AT, stops: [{ id: "1", name: "Nowhere" }] }],
    };
    expect(tourTravel(tour, travel)).toBeNull();
  });
});

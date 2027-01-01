import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { RemoteEnd, TripHalf, Waypoint } from "@/lib/tours/summary";
import type { StopWalk } from "@/lib/walks/to-stop";
import { SunTimes, UnknownEndLine, WaypointWays } from "./Journeys";
import { noTravelReason } from "./tour-texts";

const ORIGIN = { id: "8507000", name: "Bern" };
const STOP = { id: "8510414", name: "Zweisimmen, Sparenmoos" };
const PAGE = { url: "https://schweizmobil.ch/de/wanderland/route-933", site: "SchweizMobil" };
const REMOTE: RemoteEnd = { name: "Murgsee", untimed: null, website: null };
const BUS: RemoteEnd = { name: "Sparenmoos", untimed: STOP, website: null };
const LIFT: RemoteEnd = {
  name: "Jochstock",
  untimed: { id: "8531022", name: "Jochstock" },
  website: {
    value: { url: "https://www.titlis.ch/", source: "timetable" },
    source: { name: "opentransportdata.swiss", url: "https://opentransportdata.swiss" },
    license: { name: "Open use", url: "https://opentransportdata.swiss/en/terms-of-use/" },
    asOf: "2026-12-22T04:20:00.000Z",
    method: "stated",
  },
};

const HALF: TripHalf = {
  date: "2026-12-28",
  placeId: 1,
  travel: null,
  stop: null,
  walk: null,
  sun: null,
  remote: null,
  hasTimes: true,
  page: PAGE,
};
const PLACE: Waypoint = {
  id: 1,
  kind: "stop",
  name: "Sparenmoos",
  elevationM: 1800,
  forecastPage: null,
  day: null,
  danger: null,
  stations: [],
  link: null,
  stop: null,
  home: null,
};
const html = (out: Partial<TripHalf>, back: Partial<TripHalf>, place: Partial<Waypoint> = {}) =>
  renderToStaticMarkup(
    <WaypointWays
      place={{ ...PLACE, ...place }}
      view="wide"
      trip={{ out: { ...HALF, ...out }, back: { ...HALF, ...back } }}
      origin={ORIGIN}
      date="2026-12-28"
      messages={de}
    />,
  );
const links = (markup: string) =>
  [...markup.matchAll(/href="([^"]+)"/g)].map(([, href]) => href?.replaceAll("&amp;", "&"));

const TO_STOP = "https://www.sbb.ch/de?stops=Bern_I8507000%7EZweisimmen%2C+Sparenmoos_I8510414&day=2026-12-28";
const FROM_STOP = "https://www.sbb.ch/de?stops=Zweisimmen%2C+Sparenmoos_I8510414%7EBern_I8507000&day=2026-12-28";
const travel = { stop: STOP, leg: { departure: 480, arrival: 560 }, others: 0 };

it("links the website of a lift without timetable data, nothing for a bus, and the source's page where there is no stop", () => {
  const roundTrip = (remote: RemoteEnd, place?: Partial<Waypoint>) => links(html({ remote }, { remote }, place));
  // Once, not for each way.
  expect(roundTrip(LIFT)).toEqual(["https://www.titlis.ch/"]);
  expect(roundTrip(BUS)).toEqual([]);
  expect(roundTrip(REMOTE)).toEqual([PAGE.url]);
  // The waypoint links the same page itself.
  expect(roundTrip(LIFT, { link: LIFT.website })).toEqual([]);
});

it("says below a journey what the timetable states about bikes, and nothing without a note", () => {
  const withNotes = (notes?: number) => html({ travel: { ...travel, leg: { ...travel.leg, notes } } }, { stop: STOP });
  expect(withNotes(7)).toContain(
    "Velo: Reservation kann nötig sein, Mitnahme teils nicht angegeben, teils nur bei freiem Platz",
  );
  expect(withNotes(4)).toContain("Velo: Reservation kann nötig sein<");
  expect(withNotes()).not.toContain("Velo:");
});

it("links the timetable in its direction when only the connection is missing", () => {
  const markup = html({ stop: STOP }, { stop: STOP });
  expect(links(markup)).toEqual([TO_STOP, FROM_STOP]);
  expect(markup).toContain(`Hinfahrt: ${de.tour.noConnection}`);
  expect(markup).toContain(`Rückfahrt: ${de.tour.noConnection}`);
});

it("says to check whether it runs only where no website is linked", () => {
  expect(html({ remote: LIFT }, { remote: LIFT })).toContain("Haltestelle Jochstock: keine Fahrplandaten<");
  expect(html({ remote: BUS }, { remote: BUS })).toContain("keine Fahrplandaten, Betrieb selbst prüfen<");
  expect(noTravelReason({ remoteEnds: [LIFT], unknownEnd: null }, de)).toContain("Betrieb selbst prüfen");
});

it("has a journey's times where the tour starts, and its length in the note", () => {
  const markup = html({ stop: STOP, travel }, { placeId: 2, stop: STOP, travel });
  expect(markup).toContain("Hinfahrt 08:00–09:20");
  expect(markup).toContain("Kürzeste Hinfahrt (1:20 h, früheste)");
  expect(markup).not.toContain("Rückfahrt");
});

it("says nothing about the ways on a day without travel times", () => {
  expect(html({ hasTimes: false, remote: REMOTE }, { hasTimes: false, remote: REMOTE })).toBe("");
});

it("links the timetable home from a stop in between, not from the one the tour ends at", () => {
  const ends = { placeId: 2, stop: { id: "8500001", name: "Dorf" } };
  expect(links(html(ends, ends, { stop: STOP }))).toEqual([FROM_STOP]);
  expect(html(ends, ends, { stop: ends.stop })).toBe("");
  expect(html(ends, ends)).toBe("");
});

it("has the times home from a stop in between with a journey that day", () => {
  const ends = { placeId: 2, stop: { id: "8500001", name: "Dorf" } };
  const markup = html(ends, ends, { stop: STOP, home: travel });
  expect(markup).toContain("Rückfahrt 08:00–09:20");
  expect(markup).not.toContain("Hinfahrt");
});

it("says once that an end isn't known, with the source's page", () => {
  const line = (unknownEnd: "start" | null) =>
    renderToStaticMarkup(<UnknownEndLine tour={{ ...PAGE, unknownEnd }} messages={de} />);
  expect(line("start")).toContain("Start nicht bekannt");
  expect(links(line("start"))).toEqual([PAGE.url]);
  expect(line(null)).toBe("");
});

describe("sunrise and sunset", () => {
  const sun = (value: number): TripHalf["sun"] => ({
    value,
    source: { name: "NOAA", url: "https://gml.noaa.gov/grad/solcalc/" },
    license: { name: "Public domain", url: "https://www.weather.gov/disclaimer" },
    asOf: "2026-12-28T02:30:00.000Z",
    method: "calculated",
  });
  const shown = (placeId: number, endId: number) =>
    renderToStaticMarkup(
      <SunTimes
        placeId={placeId}
        trip={{ out: { placeId: 1, sun: sun(492) }, back: { placeId: endId, sun: sun(1001) } }}
        messages={de}
      />,
    );

  it("stand where the tour starts and ends, not in between", () => {
    expect(shown(1, 2)).toMatch(/aria-label="Sonnenaufgang".*08:12/);
    expect(shown(1, 2)).not.toContain("Sonnenuntergang");
    expect(shown(2, 2)).toMatch(/aria-label="Sonnenuntergang".*16:41/);
    expect(shown(2, 2)).not.toContain("Sonnenaufgang");
    expect(shown(3, 2)).toBe("");
  });

  it("stand together where a round trip starts and ends", () => {
    expect(shown(1, 1)).toMatch(/Sonnenaufgang.*08:12.*Sonnenuntergang.*16:41/);
  });
});

describe("the walk to the stop", () => {
  const walk = (value: StopWalk): TripHalf["walk"] => ({
    value,
    source: { name: "swisstopo", url: "https://www.swisstopo.admin.ch" },
    license: { name: "Open use", url: "https://www.swisstopo.admin.ch" },
    asOf: "2026-12-28T02:30:00.000Z",
    method: "calculated",
  });
  const onFoot = walk({ distanceM: 2364, climb: { ascentM: 289, descentM: 4 } });
  const straight = walk({ distanceM: 1758, climb: null });

  it("has its distance and climb, or the straight line where no path is known, also without a journey", () => {
    const markup = html({ stop: STOP, travel, walk: onFoot }, { stop: ORIGIN, walk: straight });
    expect(markup).toContain(">Fussweg: 2.4 km, 290 m Aufstieg<");
    expect(markup).toContain(">Haltestelle 1.8 km entfernt (Luftlinie)<");
  });

  it("stands only once between the same place and stop", () => {
    const back = walk({ distanceM: 2364, climb: { ascentM: 4, descentM: 289 } });
    const markup = html({ stop: STOP, travel, walk: onFoot }, { stop: STOP, travel, walk: back });
    expect(markup).toContain(">Fussweg: 2.4 km, 290 m Aufstieg<");
    expect(markup.match(/Fussweg/g)).toHaveLength(1);
  });

  it("has the numbers on the way back where it ends at another place or stop", () => {
    const back = walk({ distanceM: 900, climb: { ascentM: 4, descentM: 289 } });
    expect(html({ stop: STOP, walk: onFoot }, { stop: ORIGIN, walk: back })).toContain(
      ">Fussweg: 0.9 km, 290 m Abstieg<",
    );
    expect(html({ placeId: 2, stop: STOP, walk: onFoot }, { stop: STOP, walk: back })).toContain(
      ">Fussweg: 0.9 km, 290 m Abstieg<",
    );
  });
});

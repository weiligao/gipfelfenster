import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { RemoteEnd } from "@/lib/tours/summary";
import { MissingEnds, TripJourneys } from "./Journeys";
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

const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href?.replaceAll("&amp;", "&"));
const missing = (remoteEnds: RemoteEnd[], unknownEnd: "start" | null = null) =>
  links(renderToStaticMarkup(<MissingEnds tour={{ ...PAGE, remoteEnds, unknownEnd }} messages={de} />));

const TO_STOP = "https://www.sbb.ch/de?stops=Bern_I8507000%7EZweisimmen%2C+Sparenmoos_I8510414&day=2026-12-28";
const FROM_STOP = "https://www.sbb.ch/de?stops=Zweisimmen%2C+Sparenmoos_I8510414%7EBern_I8507000&day=2026-12-28";

it("links the website of a lift without timetable data, nothing for a bus, and the source's page where there is no stop", () => {
  expect(missing([LIFT])).toEqual(["https://www.titlis.ch/"]);
  expect(missing([BUS])).toEqual([]);
  expect(missing([REMOTE])).toEqual([PAGE.url]);
  expect(missing([], "start")).toEqual([PAGE.url]);
  expect(missing([LIFT, REMOTE])).toEqual(["https://www.titlis.ch/", PAGE.url]);
});

it("links them for each way of a trip, and the timetable in its direction when only the connection is missing", () => {
  const half = { date: "2026-12-28", travel: null, stop: null, isKnown: true, hasTimes: true, page: PAGE };
  const trip = (out: RemoteEnd | null, back: RemoteEnd | null) =>
    links(
      renderToStaticMarkup(
        <TripJourneys out={{ ...half, remote: out }} back={{ ...half, remote: back }} origin={ORIGIN} messages={de} />,
      ),
    );
  expect(trip(LIFT, BUS)).toEqual(["https://www.titlis.ch/"]);
  expect(trip(REMOTE, REMOTE)).toEqual([PAGE.url, PAGE.url]);
  const timed = { ...half, stop: STOP, remote: null };
  expect(links(renderToStaticMarkup(<TripJourneys out={timed} back={timed} origin={ORIGIN} messages={de} />))).toEqual([
    TO_STOP,
    FROM_STOP,
  ]);
});

it("says to check whether it runs only where no website is linked", () => {
  const text = (end: RemoteEnd) =>
    renderToStaticMarkup(<MissingEnds tour={{ ...PAGE, remoteEnds: [end], unknownEnd: null }} messages={de} />);
  expect(text(LIFT)).toContain("Haltestelle Jochstock: keine Fahrplandaten · ");
  expect(text(BUS)).toContain("keine Fahrplandaten, Betrieb selbst prüfen<");
  expect(noTravelReason({ remoteEnds: [LIFT], unknownEnd: null }, de)).toContain("Betrieb selbst prüfen");
});

it("says on which day each journey is, also where there is none", () => {
  const half = { stop: STOP, remote: null, isKnown: true, hasTimes: true, page: PAGE };
  const travel = { stop: STOP, leg: { departure: 480, arrival: 560 }, others: 0 };
  const html = renderToStaticMarkup(
    <TripJourneys
      out={{ ...half, date: "2026-12-28", travel }}
      back={{ ...half, date: "2026-12-29", travel: null }}
      origin={ORIGIN}
      messages={de}
    />,
  );
  expect(html).toContain("Kürzeste Hinfahrt am Mo., 28.12. (1:20 h, früheste)");
  expect(html).toContain("Kürzeste Rückfahrt am Di., 29.12.<");
});

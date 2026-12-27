import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { RemoteEnd } from "@/lib/tours/summary";
import { MissingEnds, TripJourneys } from "./Journeys";

const ORIGIN = { id: "8507000", name: "Bern" };
const STOP = { id: "8510414", name: "Zweisimmen, Sparenmoos" };
const PAGE = { url: "https://schweizmobil.ch/de/wanderland/route-933", site: "SchweizMobil" };
const REMOTE: RemoteEnd = { name: "Murgsee", stopM: 4200, untimed: null };
const UNTIMED: RemoteEnd = { name: "Sparenmoos", stopM: 2400, untimed: STOP };

const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href?.replaceAll("&amp;", "&"));
const missing = (remoteEnds: RemoteEnd[], unknownEnd: "start" | null = null) =>
  links(
    renderToStaticMarkup(
      <MissingEnds tour={{ ...PAGE, remoteEnds, unknownEnd }} origin={ORIGIN} date="2026-12-28" messages={de} />,
    ),
  );

const TO_STOP = "https://www.sbb.ch/de?stops=Bern_I8507000%7EZweisimmen%2C+Sparenmoos_I8510414&day=2026-12-28";
const FROM_STOP = "https://www.sbb.ch/de?stops=Zweisimmen%2C+Sparenmoos_I8510414%7EBern_I8507000&day=2026-12-28";

it("links the timetable of a stop without travel times, and the source's page where there is no stop", () => {
  expect(missing([UNTIMED])).toEqual([TO_STOP]);
  expect(missing([REMOTE])).toEqual([PAGE.url]);
  expect(missing([], "start")).toEqual([PAGE.url]);
  expect(missing([UNTIMED, REMOTE])).toEqual([TO_STOP, PAGE.url]);
});

it("links them for each way of a trip, in its direction, and nothing when only the connection is missing", () => {
  const half = { date: "2026-12-28", travel: null, isKnown: true, hasTimes: true, page: PAGE };
  const trip = (out: RemoteEnd | null, back: RemoteEnd | null) =>
    links(
      renderToStaticMarkup(
        <TripJourneys out={{ ...half, remote: out }} back={{ ...half, remote: back }} origin={ORIGIN} messages={de} />,
      ),
    );
  expect(trip(UNTIMED, UNTIMED)).toEqual([TO_STOP, FROM_STOP]);
  expect(trip(null, REMOTE)).toEqual([PAGE.url]);
});

import type { ReactNode } from "react";
import { formatHoursMinutes, formatMeters, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { RemoteEnd, TourSummary, TripHalf, Waypoint } from "@/lib/tours/summary";
import { BIKE_NOT_STATED, BIKE_RESERVATION, BIKE_SPACE_LIMITED } from "@/lib/travel/bike";
import { sbbLink, sbbSearchLink } from "@/lib/travel/sbb-link";
import { clockTime, type TravelStop } from "@/lib/travel/stop";
import type { StopWalk } from "@/lib/walks/to-stop";
import { ExternalLink } from "./ExternalLink";
import { missingJourney } from "./tour-texts";
import { Tooltip } from "./Tooltip";
import { SunIcon } from "./WeatherIcons";

const LINK =
  "inline-block min-h-6 py-0.5 font-normal text-glacier-600 underline underline-offset-2 hover:text-glacier-800";

/** SBB's timetable between two stops we have no journey for that day. */
function TimetableLink({
  from,
  to,
  date,
  messages,
}: {
  from: TravelStop;
  to: TravelStop;
  date: string;
  messages: Messages;
}) {
  return (
    <ExternalLink
      href={sbbSearchLink(from, to, date, messages.locale)}
      label={fill(messages.tour.onSbbLabel, { label: `${from.name} – ${to.name}` })}
      messages={messages}
      className={LINK}
    >
      {messages.tour.onSbb}
    </ExternalLink>
  );
}

/** The tour's page at its source, which may say how to get there. */
function SourceLink({ page, messages }: { page: Pick<TourSummary, "url" | "site">; messages: Messages }) {
  return (
    <ExternalLink href={page.url} messages={messages} className={LINK}>
      {fill(messages.tour.gettingThere, { site: page.site })}
    </ExternalLink>
  );
}

/** The website of a lift without timetable data: SBB's timetable doesn't know it either. Nothing for a bus. */
function LiftLink({ end: { untimed, website }, messages }: { end: RemoteEnd; messages: Messages }) {
  return (
    website && (
      <ExternalLink href={website.value.url} hint={untimed?.name} messages={messages} className={LINK}>
        {messages.tour.hutLink.own}
      </ExternalLink>
    )
  );
}

/** Where a tour starts or ends isn't known: what is said of it, with its source's page. */
export function UnknownEndLine({
  tour,
  messages,
}: {
  tour: Pick<TourSummary, "unknownEnd" | "url" | "site">;
  messages: Messages;
}) {
  return (
    tour.unknownEnd && (
      <p className="text-rock-800">
        {messages.tour.ends[tour.unknownEnd]}
        {" · "}
        <SourceLink page={tour} messages={messages} />
      </p>
    )
  );
}

type Way = "out" | "back";

/**
 * One of the two journeys the travel time adds up, as a line with its times. It opens a note with its length and whether
 * there are slower ones arriving earlier or leaving later in the title, departure and arrival on two lines, the hub of a
 * journey joined there, and a link that opens the connection in SBB's timetable.
 */
function JourneyNote({
  id,
  way,
  date,
  travel: { stop, leg, others },
  origin,
  messages,
}: {
  id: string;
  way: Way;
  origin: TravelStop;
  messages: Messages;
  date: string;
  travel: NonNullable<TripHalf["travel"]>;
}) {
  const text = messages.tour;
  const [from, to] = way === "out" ? [origin, stop] : [stop, origin];
  const [label, none, some] =
    way === "out" ? [text.outbound, text.earliest, text.earlier] : [text.return, text.latest, text.later];
  const departure = clockTime(leg.departure);
  const arrival = clockTime(leg.arrival);
  return (
    <Tooltip
      id={id}
      look="value"
      label={label}
      align="start"
      closeLabel={messages.common.close}
      trigger={fill(text.wayTimes, { way: text.ways[way], from: departure, to: arrival })}
    >
      <p className="font-medium text-rock-500">
        {fill(text.journeyTitle, {
          label,
          duration: formatHoursMinutes(leg.arrival - leg.departure),
          others: others === 0 ? none : fill(some, { count: others }),
        })}
      </p>
      <ol className="mt-0.5 ml-1 border-l-2 border-rock-200 pl-2 tabular-nums">
        {[
          { key: "departure", time: departure, name: from.name },
          { key: "arrival", time: arrival, name: to.name },
        ].map(({ key, time, name }) => (
          <li key={key} className="flex items-baseline gap-2">
            <span className="w-10 shrink-0">{time}</span>
            <span>{name}</span>
          </li>
        ))}
      </ol>
      {leg.via && <p className="mt-1 text-rock-600">{fill(text.via, { hub: leg.via.name })}</p>}
      <ExternalLink
        href={sbbLink(from, to, date, leg.departure, messages.locale)}
        label={fill(text.onSbbLabel, { label })}
        messages={messages}
        className={LINK}
      >
        {text.onSbb}
      </ExternalLink>
    </Tooltip>
  );
}

/** What to mind on the way with a bike, as far as the timetable says. */
function BikeLine({ bike, messages }: { bike: number; messages: Messages }) {
  const text = messages.tour.bike;
  const notes = [
    bike & BIKE_RESERVATION ? text.reservation : [],
    bike & BIKE_SPACE_LIMITED ? text.limited : [],
    bike & BIKE_NOT_STATED ? text.notStated : [],
  ].flat();
  return <p className="font-normal text-rock-600">{fill(text.line, { notes: notes.join(", ") })}</p>;
}

/** Less than this up or down isn't worth a word. */
const MIN_CLIMB_M = 10;

/** How far the stop is on foot, or in a straight line where no path is known; no time, as for the tour itself. */
function WalkLine({ walk: { distanceM, climb }, messages }: { walk: StopWalk; messages: Messages }) {
  const text = messages.tour.walk;
  const km = formatNumber(distanceM / 1000, messages.intlLocale);
  const climbs = (["ascent", "descent"] as const).flatMap((way) => {
    const meters = Math.round((climb?.[`${way}M`] ?? 0) / 10) * 10;
    return meters >= MIN_CLIMB_M ? fill(text[way], { climb: formatMeters(meters, messages.intlLocale) }) : [];
  });
  return (
    <p className="font-normal text-rock-600 tabular-nums">
      {climb ? fill(text.onFoot, { way: [`${km} km`, ...climbs].join(", ") }) : fill(text.straight, { km })}
    </p>
  );
}

/** Why there is no way there or back, and where to find out more. */
function MissingWay({
  way,
  half,
  origin,
  place,
  messages,
}: {
  /** Null for both, where one starts and ends at one place without a stop. */
  way: Way | null;
  half: TripHalf;
  origin: TravelStop;
  place: Waypoint;
  messages: Messages;
}) {
  const text = messages.tour;
  const { remote, stop, page, date } = half;
  const reason = missingJourney(half, messages);
  let link: ReactNode = <SourceLink page={page} messages={messages} />;
  if (remote?.untimed) {
    // Its website may stand below already, as the waypoint's.
    const isLinked = !remote.website || remote.website.value.url === place.link?.value.url;
    link = isLinked ? null : <LiftLink end={remote} messages={messages} />;
  } else if (stop) {
    const [from, to] = way === "back" ? [stop, origin] : [origin, stop];
    link = <TimetableLink from={from} to={to} date={date} messages={messages} />;
  }
  return (
    <div>
      <p>{way ? fill(text.wayWith, { way: text.ways[way], value: reason }) : reason}</p>
      {link}
    </div>
  );
}

/**
 * Below a waypoint's name: the way there where the tour starts and the way home where it ends, or why there is none.
 * At a stop in between, the way home from there, for who cuts the tour short; without one that day, SBB's timetable.
 */
export function WaypointWays({
  place,
  view,
  trip,
  origin,
  date,
  messages,
}: {
  place: Waypoint;
  /** The table is on the page twice, for wide and narrow windows. */
  view: string;
  trip: Record<Way, TripHalf>;
  origin: TravelStop;
  /** The day searched (YYYY-MM-DD). */
  date: string;
  messages: Messages;
}) {
  const text = messages.tour;
  const wayLine = (way: Way, day: string, travel: TripHalf["travel"]) =>
    travel && (
      // Makes up for the button's negative margin: 24 px to tap for each.
      <div key={way} className="py-0.5">
        <JourneyNote
          id={`journey-${way}-${place.id}-${view}`}
          way={way}
          date={day}
          travel={travel}
          origin={origin}
          messages={messages}
        />
        {travel.leg.bike !== undefined && <BikeLine bike={travel.leg.bike} messages={messages} />}
      </div>
    );
  const ways = (["out", "back"] as const).filter((way) => trip[way].placeId === place.id);
  if (ways.length === 0) {
    const isEnd = [trip.out, trip.back].some(({ travel, stop }) => (travel?.stop ?? stop)?.id === place.stop?.id);
    if (!place.stop || isEnd || place.stop.id === origin.id) {
      return null;
    }
    return (
      wayLine("back", date, place.home) ?? (
        <ExternalLink
          href={sbbSearchLink(place.stop, origin, date, messages.locale)}
          hint={place.stop.name}
          messages={messages}
          className={LINK}
        >
          {fill(text.wayWith, { way: text.ways.back, value: text.onSbb })}
        </ExternalLink>
      )
    );
  }
  if (!trip.out.hasTimes) {
    return null;
  }
  const { remote } = trip.out;
  if (ways.length === 2 && remote) {
    return <MissingWay way={null} half={trip.out} origin={origin} place={place} messages={messages} />;
  }
  const [stopThere, stopBack] = [trip.out, trip.back].map(({ travel, stop }) => (travel?.stop ?? stop)?.id);
  // Then the way back is the way there reversed, which stands above.
  const sameWalk = ways.length === 2 && stopThere === stopBack;
  return ways.map((way) => {
    const half = trip[way];
    return (
      <div key={way}>
        {wayLine(way, half.date, half.travel) ?? (
          <MissingWay way={way} half={half} origin={origin} place={place} messages={messages} />
        )}
        {half.walk && !(way === "back" && sameWalk) && <WalkLine walk={half.walk.value} messages={messages} />}
      </div>
    );
  });
}

/** Below the ways of a waypoint: sunrise where the tour starts, sunset where it ends; both on one line for a round trip. */
export function SunTimes({
  placeId,
  trip,
  messages,
}: {
  placeId: number;
  trip: Record<Way, Pick<TripHalf, "placeId" | "sun">>;
  messages: Messages;
}) {
  const times = (
    [
      ["sunrise", trip.out],
      ["sunset", trip.back],
    ] as const
  ).flatMap(([kind, half]) => (half.sun && half.placeId === placeId ? [{ kind, minutes: half.sun.value }] : []));
  return (
    times.length > 0 && (
      <p className="flex gap-3 py-0.5 font-normal text-rock-600 tabular-nums">
        {times.map(({ kind, minutes }) => (
          <span key={kind} className="flex items-center gap-1.5">
            <SunIcon kind={kind} label={messages.tour[kind]} />
            {clockTime(minutes)}
          </span>
        ))}
      </p>
    )
  );
}

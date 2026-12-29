import type { ReactNode } from "react";
import { formatDay, formatHoursMinutes } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { RemoteEnd, TourSummary, TripHalf } from "@/lib/tours/summary";
import { sbbLink, sbbSearchLink } from "@/lib/travel/sbb-link";
import { clockTime, type TravelStop } from "@/lib/travel/stop";
import { ExternalLink } from "./ExternalLink";
import { missingJourney, remoteEnd } from "./tour-texts";

interface Journey {
  /** YYYY-MM-DD. */
  date: string;
  label: string;
  from: TravelStop;
  to: TravelStop;
  leg: { departure: number; arrival: number; via?: TravelStop };
  others: string;
}

/** A way there or back that there is none of. */
interface Missing {
  label: string;
  reason: string;
  /** Where to find out more. */
  link: ReactNode;
}

const LINK = "inline-block py-1 text-glacier-600 underline underline-offset-2 hover:text-glacier-800";

const languageOf = (messages: Messages) => (messages.intlLocale.startsWith("de") ? "de" : "en");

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
      href={sbbSearchLink(from, to, date, languageOf(messages))}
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

/** Why a tour has no travel time at all: each start or end without one, and where to find out more. */
export function MissingEnds({
  tour,
  messages,
}: {
  tour: Pick<TourSummary, "remoteEnds" | "unknownEnd" | "url" | "site">;
  messages: Messages;
}) {
  const { remoteEnds, unknownEnd } = tour;
  return (
    <div className="space-y-1 text-rock-800">
      {remoteEnds.map((end) => (
        <p key={end.name}>
          {remoteEnd(end, messages)}
          {end.website && (
            <>
              {" · "}
              <LiftLink end={end} messages={messages} />
            </>
          )}
        </p>
      ))}
      {unknownEnd && <p>{messages.tour.ends[unknownEnd]}</p>}
      {(unknownEnd ?? remoteEnds.some(({ untimed }) => !untimed)) && <SourceLink page={tour} messages={messages} />}
    </div>
  );
}

/**
 * The two journeys the travel time adds up: each with its day, its length and whether there are slower
 * ones arriving earlier or leaving later in the title, departure and arrival on two lines, the
 * hub of a journey joined there, and a link that opens the connection in SBB's timetable.
 */
function Journeys({ journeys, messages }: { journeys: (Journey | Missing)[]; messages: Messages }) {
  const text = messages.tour;
  const language = languageOf(messages);
  return (
    <div className="grid max-w-xl gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-1">
      {journeys.map((journey) => {
        const { label } = journey;
        if ("reason" in journey) {
          return (
            <div key={label}>
              <p className="font-medium text-rock-500">{label}</p>
              <p className="mt-0.5 text-rock-800">{journey.reason}</p>
              {journey.link}
            </div>
          );
        }
        const { date, from, to, leg, others } = journey;
        return (
          <div key={label}>
            <p className="font-medium text-rock-500">
              {fill(text.journeyTitle, { label, duration: formatHoursMinutes(leg.arrival - leg.departure), others })}
            </p>
            <ol className="mt-0.5 ml-1 border-l-2 border-rock-200 pl-2 text-rock-800 tabular-nums">
              {[
                { key: "departure", minutes: leg.departure, stop: from },
                { key: "arrival", minutes: leg.arrival, stop: to },
              ].map(({ key, minutes, stop }) => (
                <li key={key} className="flex items-baseline gap-2">
                  <span className="w-10 shrink-0">{clockTime(minutes)}</span>
                  <span>{stop.name}</span>
                </li>
              ))}
            </ol>
            {leg.via && <p className="mt-1 text-rock-600">{fill(text.via, { hub: leg.via.name })}</p>}
            <ExternalLink
              href={sbbLink(from, to, date, leg.departure, language)}
              label={fill(text.onSbbLabel, { label })}
              messages={messages}
              className={LINK}
            >
              {text.onSbb}
            </ExternalLink>
          </div>
        );
      })}
    </div>
  );
}

/** The way to where a tour starts and home from where it ends, each on its day, or why there is none. */
export function TripJourneys({
  out,
  back,
  origin,
  messages,
}: {
  out: TripHalf;
  back: TripHalf;
  origin: TravelStop;
  messages: Messages;
}) {
  const text = messages.tour;
  const linkOf = ({ remote, stop, page, date }: TripHalf, isReturn: boolean) => {
    if (remote?.untimed) {
      return <LiftLink end={remote} messages={messages} />;
    }
    if (stop) {
      const [from, to] = isReturn ? [stop, origin] : [origin, stop];
      return <TimetableLink from={from} to={to} date={date} messages={messages} />;
    }
    return <SourceLink page={page} messages={messages} />;
  };
  // With the date, as a tour put together can take several days.
  const labelOf = (label: string, date: string) =>
    fill(text.journeyOn, { label, date: formatDay(date, messages.intlLocale) });
  const outbound = labelOf(text.outbound, out.date);
  const homeward = labelOf(text.return, back.date);
  const others = (count: number, none: string, some: string) => (count === 0 ? none : fill(some, { count }));
  return (
    <Journeys
      journeys={[
        out.travel
          ? {
              label: outbound,
              date: out.date,
              from: origin,
              to: out.travel.stop,
              leg: out.travel.leg,
              others: others(out.travel.others, text.earliest, text.earlier),
            }
          : { label: outbound, reason: missingJourney("start", out, messages), link: linkOf(out, false) },
        back.travel
          ? {
              label: homeward,
              date: back.date,
              from: back.travel.stop,
              to: origin,
              leg: back.travel.leg,
              others: others(back.travel.others, text.latest, text.later),
            }
          : { label: homeward, reason: missingJourney("end", back, messages), link: linkOf(back, true) },
      ]}
      messages={messages}
    />
  );
}

import { formatHoursMinutes } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TripHalf } from "@/lib/tours/summary";
import { sbbLink } from "@/lib/travel/sbb-link";
import { clockTime, type TravelStop } from "@/lib/travel/stop";
import { ExternalLink } from "./ExternalLink";
import { missingJourney } from "./tour-texts";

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
}

/**
 * The two journeys the travel time adds up: each with its length and whether there are slower
 * ones arriving earlier or leaving later in the title, departure and arrival on two lines, the
 * hub of a journey joined there, and a link that opens the connection in SBB's timetable.
 */
function Journeys({ journeys, messages }: { journeys: (Journey | Missing)[]; messages: Messages }) {
  const text = messages.tour;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <div className="grid max-w-xl gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-1">
      {journeys.map((journey) => {
        const { label } = journey;
        if ("reason" in journey) {
          return (
            <div key={label}>
              <p className="font-medium text-rock-500">{label}</p>
              <p className="mt-0.5 text-rock-800">{journey.reason}</p>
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
              className="inline-block py-1 text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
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
  const others = (count: number, none: string, some: string) => (count === 0 ? none : fill(some, { count }));
  return (
    <Journeys
      journeys={[
        out.travel
          ? {
              label: text.outbound,
              date: out.date,
              from: origin,
              to: out.travel.stop,
              leg: out.travel.leg,
              others: others(out.travel.others, text.earliest, text.earlier),
            }
          : { label: text.outbound, reason: missingJourney("start", out, messages) },
        back.travel
          ? {
              label: text.return,
              date: back.date,
              from: back.travel.stop,
              to: origin,
              leg: back.travel.leg,
              others: others(back.travel.others, text.latest, text.later),
            }
          : { label: text.return, reason: missingJourney("end", back, messages) },
      ]}
      messages={messages}
    />
  );
}

import type { ReactNode } from "react";
import { formatHoursMinutes, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { ConditionsCause } from "@/lib/conditions/rating";
import type { Rated } from "@/lib/ratings";
import type { Sourced } from "@/lib/sourced";
import type { TourSummary } from "@/lib/tours/summary";
import type { WeatherCause } from "@/lib/weather/rating";
import { sbbLink } from "@/lib/travel/sbb-link";
import { clockTime, type TravelStop } from "@/lib/travel/stop";
import { ExternalLink } from "./ExternalLink";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { RatingLine, WaypointTable } from "./WeatherDetails";

/**
 * Everything about one tour on one day: the values, the two journeys the travel time adds up,
 * the weather and conditions ratings, and the values at each waypoint. On the tour's page, and
 * compact in a row of the list, where the values are columns from sm up.
 */

export function meters(value: Sourced<number> | null, messages: Messages): string | null {
  return value ? formatMeters(value.value, messages.intlLocale) : null;
}

export interface TourRating {
  key: "weather" | "conditions";
  label: string;
  rated: Rated<WeatherCause | ConditionsCause> | null;
  /** Why it is missing: no forecast for the day, none at the tour's points, or no snow depth. */
  missing: string;
}

export function tourRatings(tour: TourSummary, withWeather: boolean, messages: Messages): TourRating[] {
  const text = messages.tour;
  const weather = tour.weather;
  const missing = withWeather ? text.noForecastTour : text.noForecastDay;
  return [
    { key: "weather", label: text.weather, rated: weather?.value.weather ?? null, missing },
    {
      key: "conditions",
      label: text.conditions,
      rated: weather?.value.conditions ?? null,
      missing: weather ? text.noSnowDepth : missing,
    },
  ];
}

interface Journey {
  label: string;
  from: TravelStop;
  to: TravelStop;
  leg: { departure: number; arrival: number };
  others: string;
}

/**
 * The two journeys the travel time adds up: each with its length and whether there are slower
 * ones arriving earlier or leaving later in the title, departure and arrival on two lines, and
 * a link that opens the connection in SBB's timetable.
 */
function Journeys({ journeys, date, messages }: { journeys: Journey[]; date: string; messages: Messages }) {
  const text = messages.tour;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <div className="grid max-w-xl gap-x-6 gap-y-3 sm:grid-cols-2">
      {journeys.map(({ label, from, to, leg, others }) => (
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
          <ExternalLink
            href={sbbLink(from, to, date, leg.departure, language)}
            label={fill(text.onSbbLabel, { label })}
            messages={messages}
            className="inline-block py-1 text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            {text.onSbb}
          </ExternalLink>
        </div>
      ))}
    </div>
  );
}

/** A part of the details: its heading in a label column from sm up, above it on phones. */
function Section({ heading, compact, children }: { heading: string; compact: boolean; children: ReactNode }) {
  const Heading = compact ? "h3" : "h2";
  return (
    <section
      className={`sm:grid sm:gap-x-6 ${compact ? "sm:grid-cols-[7rem_minmax(0,1fr)]" : "border-t border-rock-200 pt-4 sm:grid-cols-[8rem_minmax(0,1fr)]"}`}
    >
      <Heading className={`${compact ? "mb-1" : "mb-2"} font-semibold text-rock-700`}>{heading}</Heading>
      <div>{children}</div>
    </section>
  );
}

export function TourDetails({
  tour,
  origin,
  date,
  withTravel,
  withWeather,
  messages,
  compact = false,
}: {
  tour: TourSummary;
  /** Where the travel times start, and the day (YYYY-MM-DD), for the SBB links. */
  origin: TravelStop;
  date: string;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
  /** In a row of the list: smaller, h3 headings, and the values only on phones. */
  compact?: boolean;
}) {
  const text = messages.tour;
  const travel = tour.travel;
  const travelTime = travel ? formatHoursMinutes(travel.minutes) : null;
  const values: [string, ReactNode][] = [
    [text.grade, tour.grade?.value.label ?? null],
    [text.ascent, meters(tour.ascentM, messages)],
    [text.descent, meters(tour.descentM, messages)],
    [text.highestPoint, meters(tour.highestPointM, messages)],
  ];
  const others = (count: number, none: string, some: string) => (count === 0 ? none : fill(some, { count }));
  const journeys: Journey[] = travel
    ? [
        {
          label: text.outbound,
          from: origin,
          to: travel.startStop,
          leg: travel.out,
          others: others(travel.earlierOut, text.earliest, text.earlier),
        },
        {
          label: text.return,
          from: travel.endStop,
          to: origin,
          leg: travel.back,
          others: others(travel.laterBack, text.latest, text.later),
        },
      ]
    : [];
  const weather = tour.weather;
  return (
    <div className={compact ? "space-y-3 text-xs sm:space-y-4" : "space-y-4 text-sm"}>
      <dl
        className={
          compact
            ? "grid grid-cols-2 gap-x-4 gap-y-2 sm:hidden"
            : "grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6"
        }
      >
        <div>
          <dt className="font-medium text-rock-500">{text.routeType}</dt>
          <dd className="flex items-center gap-1 text-rock-800">
            <RouteTypeIcon type={tour.routeType} />
            {text.routeTypes[tour.routeType]}
          </dd>
        </div>
        {values.map(([label, value]) => (
          <div key={label}>
            <dt className="font-medium text-rock-500">{label}</dt>
            <dd className="text-rock-800 tabular-nums">{value ?? text.noCamptocampValue}</dd>
          </div>
        ))}
        {withTravel && (
          <div>
            <dt className="font-medium text-rock-500">{text.travel}</dt>
            <dd className="text-rock-800 tabular-nums">{travelTime ?? text.noConnection}</dd>
          </div>
        )}
      </dl>
      {withTravel && (
        <Section heading={text.sections.travel} compact={compact}>
          {travel ? (
            <Journeys journeys={journeys} date={date} messages={messages} />
          ) : (
            <p className="text-rock-700">{text.noConnection}</p>
          )}
        </Section>
      )}
      <Section heading={text.sections.ratings} compact={compact}>
        <div className="space-y-1">
          {tourRatings(tour, withWeather, messages).map(({ key, label, rated, missing }) => (
            <RatingLine key={key} label={label} rated={rated} missing={missing} messages={messages} />
          ))}
        </div>
      </Section>
      {weather && (
        <Section heading={text.sections.waypoints} compact={compact}>
          <WaypointTable weather={weather} messages={messages} />
        </Section>
      )}
    </div>
  );
}

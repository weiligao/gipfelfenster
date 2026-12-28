"use client";

import type { ReactNode } from "react";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { formatHoursMinutes, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import type { TourSummary, TripHalf } from "@/lib/tours/summary";
import type { TravelStop } from "@/lib/travel/stop";
import { ExternalLink } from "./ExternalLink";
import { MissingEnds, TripJourneys } from "./Journeys";
import { RecentReports } from "./RecentReports";
import { noTravelReason } from "./tour-texts";
import { TourSources } from "./TourTitle";
import { RatingValue, WaypointTable } from "./WeatherDetails";

/** Values whose columns need 900 px; below that only the tour's page has them. */
export const widerKeys = new Set(["descent", "highest"]);

function meters(value: Sourced<number> | null, messages: Messages) {
  return value ? formatMeters(value.value, messages.intlLocale) : null;
}

/** What a tour's row and its page both show. */
export function tourValues(tour: TourSummary, withWeather: boolean, messages: Messages) {
  const text = messages.tour;
  const noSourceValue = fill(text.noSourceValue, { source: tour.site });
  const travel = tour.travel;
  // [key, label, value or null when its source doesn't give it]: columns in the list, below the title on phones.
  const values: [string, string, ReactNode][] = [
    ["grade", text.grade, tour.grade?.value.label ?? null],
    ["ascent", text.ascent, meters(tour.ascentM, messages)],
    ["descent", text.descent, meters(tour.descentM, messages)],
    ["highest", text.highestPoint, meters(tour.highestPointM, messages)],
  ];
  const noTravel = noTravelReason(tour, messages);
  const travelTime = travel ? formatHoursMinutes(travel.minutes) : null;
  const weather = tour.weather;
  // Why a rating is missing: no forecast for the day, none at the tour's points, or no snow depth.
  let missing = text.noForecastDay;
  if (withWeather) {
    missing = text.noForecastTour;
  }
  const conditions = weather?.value.conditions ?? null;
  let conditionsMissing = missing;
  if (weather) {
    conditionsMissing = text.noSnowDepth;
  }
  const ratings = [
    {
      key: "weather",
      label: text.weather,
      rated: weather?.value.weather ?? null,
      missing,
    },
    {
      key: "conditions",
      label: text.conditions,
      rated: conditions,
      missing: conditionsMissing,
    },
  ];
  return { values, noSourceValue, travelTime, noTravel, ratings };
}

/** A part of the page, with its heading. */
function Section({ heading, children, className = "" }: { heading: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <h2 className="mb-2 font-semibold text-rock-700">{heading}</h2>
      {children}
    </section>
  );
}

const FOUND = { remote: null, stop: null, isKnown: true, hasTimes: true };

/** On a tour's page: its values for the day, and how to get there. */
export function TourDetails({
  tour,
  withTravel,
  withWeather,
  origin,
  date,
  trip,
  otherTours,
  messages,
}: {
  tour: TourSummary;
  withTravel: boolean;
  withWeather: boolean;
  /** Where the travel times start, and the day searched (YYYY-MM-DD), for the SBB links. */
  origin: TravelStop;
  date: string;
  /** The ways there and back each on its own. */
  trip: Record<"out" | "back", TripHalf>;
  /** Its variants, and the tours before and after it. */
  otherTours?: ReactNode;
  messages: Messages;
}) {
  const text = messages.tour;
  const { values, noSourceValue, travelTime, noTravel, ratings } = tourValues(tour, withWeather, messages);
  const { travel, weather } = tour;
  // With both ways the tour's own, else the one it has.
  const there = travel && {
    out: { ...FOUND, page: tour, date, travel: { stop: travel.startStop, leg: travel.out, others: travel.earlierOut } },
    back: { ...FOUND, page: tour, date, travel: { stop: travel.endStop, leg: travel.back, others: travel.laterBack } },
  };
  const journeys = there ?? tour.noConnection ?? (trip.out.travel || trip.back.travel ? trip : null);
  const isMissingEnds = withTravel && !journeys && (tour.remoteEnds.length > 0 || tour.unknownEnd !== null);
  // Waypoints and travel; what follows them spans both columns.
  const sideBySide = Boolean((journeys ?? isMissingEnds) && tour.weather);
  const fullWidth = sideBySide ? "xl:col-span-2" : "";
  return (
    <div
      className={`grid gap-y-6 text-sm ${sideBySide ? "xl:grid-cols-[auto_16rem] xl:justify-start xl:gap-x-16" : ""}`}
    >
      {/* From xl up waypoints and travel sit side by side; everything else follows below, one after another. */}
      <dl className={`grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 ${fullWidth}`}>
        {values.map(([, label, value]) => (
          <div key={label} className={value === null ? "col-span-2" : ""}>
            <dt className="font-medium text-rock-500">{label}</dt>
            <dd className="text-rock-800 tabular-nums">{value ?? noSourceValue}</dd>
          </div>
        ))}
        {withTravel && !isMissingEnds && !tour.noConnection && (
          <div className={travelTime === null ? "col-span-2" : ""}>
            <dt className="font-medium text-rock-500">{text.travel}</dt>
            <dd className="text-rock-800 tabular-nums">{travelTime ?? noTravel}</dd>
          </div>
        )}
        {ratings.map(({ key, label, rated, missing: reason }) => (
          <div key={key}>
            <dt className="font-medium text-rock-500">{label}</dt>
            <dd className="text-rock-800">
              <RatingValue rated={rated} missing={reason} messages={messages} />
            </dd>
          </div>
        ))}
      </dl>
      {tour.approachUrl && (
        <Section heading={text.sections.approach} className={fullWidth}>
          <ExternalLink href={tour.approachUrl} messages={messages}>
            {text.approach}
          </ExternalLink>
        </Section>
      )}
      {otherTours && <div className={`space-y-6 ${fullWidth}`}>{otherTours}</div>}
      {weather && (
        <Section heading={text.sections.waypoints}>
          <WaypointTable weather={weather} profile={ACTIVITY_PROFILES[tour.activity]} messages={messages} />
        </Section>
      )}
      {(journeys ?? isMissingEnds) && (
        <Section heading={text.sections.travel}>
          {journeys ? (
            <TripJourneys {...journeys} origin={origin} messages={messages} />
          ) : (
            <MissingEnds tour={tour} origin={origin} date={date} messages={messages} />
          )}
        </Section>
      )}
      {tour.reports && (
        <Section heading={text.sections.reports} className={fullWidth}>
          <RecentReports reports={tour.reports} messages={messages} />
        </Section>
      )}
      <Section heading={text.sections.sources} className={fullWidth}>
        <TourSources tour={tour} messages={messages} />
      </Section>
    </div>
  );
}

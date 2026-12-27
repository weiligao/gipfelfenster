"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { formatHoursMinutes, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import type { TourSummary } from "@/lib/tours/summary";
import { sbbLink } from "@/lib/travel/sbb-link";
import { clockTime, type TravelStop } from "@/lib/travel/stop";
import { ExternalLink } from "./ExternalLink";
import { RecentReports } from "./RecentReports";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { MapLink, moreRoutesHeading, SimilarTours, variantFacts } from "./TourLinks";
import { noTravelReason } from "./tour-texts";
import { TourTitle } from "./TourTitle";
import { useJson } from "./useJson";
import { RatingValue, WaypointTable } from "./WeatherDetails";

/** Values whose columns need 900 px; below that they are in the details. */
export const widerKeys = new Set(["descent", "highest"]);

function meters(value: Sourced<number> | null, messages: Messages) {
  return value ? formatMeters(value.value, messages.intlLocale) : null;
}

/** What a tour's row and its details both show. */
export function tourValues(tour: TourSummary, withWeather: boolean, messages: Messages) {
  const text = messages.tour;
  const noSourceValue = fill(text.noSourceValue, { source: tour.site });
  const typeName = text.routeTypes[tour.routeType];
  const travel = tour.travel;
  // [key, label, value or null when its source doesn't give it]: columns from sm up, the details below sm.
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
  return { typeName, values, noSourceValue, travelTime, noTravel, ratings };
}

interface Journey {
  label: string;
  from: TravelStop;
  to: TravelStop;
  leg: { departure: number; arrival: number; via?: TravelStop };
  others: string;
}

/**
 * The two journeys the travel time adds up: each with its length and whether there are slower
 * ones arriving earlier or leaving later in the title, departure and arrival on two lines, the
 * hub of a journey joined there, and a link that opens the connection in SBB's timetable.
 */
function Journeys({ journeys, date, messages }: { journeys: Journey[]; date: string; messages: Messages }) {
  const text = messages.tour;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <div className="grid max-w-xl gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-1">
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
      ))}
    </div>
  );
}

/** A part of the details sheet: its heading in a label column from sm up, above it on phones. */
function Section({ heading, children, className = "" }: { heading: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <h3 className="mb-2 font-semibold text-rock-700">{heading}</h3>
      {children}
    </section>
  );
}

interface Shared {
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  /** Where the travel times start, and the day searched (YYYY-MM-DD), for the SBB links. */
  origin: TravelStop;
  date: string;
  messages: Messages;
}

/** A variant, whose values load when it is opened and show below it. */
function Variant({ route, shared }: { route: TourSummary["moreRoutes"][number]; shared: Shared }) {
  const { search, messages } = shared;
  const [open, setOpen] = useState(false);
  const id = useId();
  const url = open ? `/api/tours/${route.id}${tourSearchQuery({ ...search, view: "list" })}` : null;
  const answer = useJson<TourSummary>(url);
  const tour = answer?.data ?? null;
  const failed = answer?.url === url && answer.data === null;
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
        className="group flex min-h-8 cursor-pointer items-start gap-1.5 py-1.5 text-left"
      >
        <svg
          aria-hidden="true"
          className={`mt-0.5 h-3 w-3 shrink-0 text-rock-500 transition-transform ${open ? "rotate-90" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
        </svg>
        <span>
          <span className="text-glacier-600 group-hover:underline">{route.title}</span>
          {variantFacts(route, messages).map((fact) => ` · ${fact}`)}
        </span>
      </button>
      <div id={id} hidden={!open} className="mt-1 mb-3 border-l-2 border-rock-200 py-1 pl-4">
        {failed && <p role="alert">{messages.map.tourError}</p>}
        {!tour && !failed && <p className="text-rock-600">{messages.results.loading}</p>}
        {tour && (
          <>
            <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <TourTitle tour={tour} messages={messages} />
              </span>
              <MapLink id={tour.id} search={search}>
                {messages.tour.showOnMap}
              </MapLink>
            </p>
            <TourDetails tour={tour} variant {...shared} />
          </>
        )}
      </div>
    </li>
  );
}

/** The tour's first variants; the others load when one asks for them. */
function Variants({ tour, shared }: { tour: TourSummary; shared: Shared }) {
  const { search, messages } = shared;
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const first = tour.moreRoutes;
  const url = all ? `/api/tours/${tour.id}${tourSearchQuery({ ...search, view: "list" })}` : null;
  const answer = useJson<TourSummary>(url);
  const loaded = answer?.data?.moreRoutes ?? null;
  const failed = answer?.url === url && answer.data === null;
  const isLoaded = loaded !== null;
  useEffect(() => {
    if (isLoaded) {
      // The button that had the focus is gone: on to the first variant it added.
      list.current?.children[first.length]?.querySelector("button")?.focus();
    }
  }, [isLoaded, first.length]);
  return (
    <>
      <ul ref={list} className="text-rock-800">
        {(loaded ?? first).map((route) => (
          <Variant key={route.id} route={route} shared={shared} />
        ))}
      </ul>
      {!loaded && !failed && tour.moreRoutesTotal > first.length && (
        <button
          type="button"
          aria-disabled={all}
          onClick={() => setAll(true)}
          className="min-h-8 cursor-pointer py-1.5 text-glacier-600 hover:underline"
        >
          {all ? messages.results.loading : fill(messages.tour.showAll, { count: tour.moreRoutesTotal })}
        </button>
      )}
      {failed && <p role="alert">{messages.map.tourError}</p>}
    </>
  );
}

/** All of a tour's values for the day; as a `variant` within another tour's details, without that tour's list of variants. */
export function TourDetails({ tour, variant = false, ...shared }: Shared & { tour: TourSummary; variant?: boolean }) {
  const { withTravel, withWeather, origin, date, messages } = shared;
  const text = messages.tour;
  const { typeName, values, noSourceValue, travelTime, noTravel, ratings } = tourValues(tour, withWeather, messages);
  const { travel, weather } = tour;
  const phoneOnly = variant ? "" : "sm:hidden";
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
  // Waypoints and travel; what follows them spans both columns.
  const sideBySide = Boolean(tour.travel && tour.weather);
  const fullWidth = sideBySide ? "xl:col-span-2" : "";
  return (
    <div
      className={`grid gap-y-6 text-xs sm:gap-y-4 ${sideBySide ? `xl:grid-cols-[auto_16rem] xl:gap-x-16 ${variant ? "xl:justify-start" : "xl:justify-center"}` : ""}`}
    >
      {/* A variant has the link next to its title. */}
      {!variant && (
        <p className={fullWidth}>
          <MapLink id={tour.id} search={shared.search}>
            {text.showOnMap}
          </MapLink>
        </p>
      )}
      {/* From xl up waypoints and travel sit side by side; everything else follows below, one after another. The values are for narrow screens only. */}
      {/* The values that aren't columns: all of them on phones, descent and highest point below 900 px. A variant has no row, so it lists them all. */}
      <dl
        className={`grid grid-cols-2 gap-x-4 gap-y-2 ${variant ? `sm:grid-cols-4 ${fullWidth}` : "min-[900px]:hidden"}`}
      >
        <div className={phoneOnly}>
          <dt className="font-medium text-rock-500">{text.routeType}</dt>
          <dd className="flex items-center gap-1 text-rock-800">
            <RouteTypeIcon type={tour.routeType} />
            {typeName}
          </dd>
        </div>
        {values.map(([key, label, value]) => (
          <div key={label} className={`${value === null ? "col-span-2" : ""} ${widerKeys.has(key) ? "" : phoneOnly}`}>
            <dt className="font-medium text-rock-500">{label}</dt>
            <dd className="text-rock-800 tabular-nums">{value ?? noSourceValue}</dd>
          </div>
        ))}
        {withTravel && (
          <div className={`${travelTime === null ? "col-span-2" : ""} ${phoneOnly}`}>
            <dt className="font-medium text-rock-500">{text.travel}</dt>
            <dd className="text-rock-800 tabular-nums">{travelTime ?? noTravel}</dd>
          </div>
        )}
        {/* From sm up the row's rating cells show the ratings, and their notes the reasons. */}
        {ratings.map(({ key, label, rated, missing: reason }) => (
          <div key={key} className={phoneOnly}>
            <dt className="font-medium text-rock-500">{label}</dt>
            <dd className="text-rock-800">
              <RatingValue rated={rated} missing={reason} messages={messages} />
            </dd>
          </div>
        ))}
      </dl>
      {weather && (
        <Section heading={text.sections.waypoints}>
          <WaypointTable weather={weather} profile={ACTIVITY_PROFILES[tour.activity]} messages={messages} />
        </Section>
      )}
      {travel && (
        <Section heading={text.sections.travel}>
          <Journeys journeys={journeys} date={date} messages={messages} />
        </Section>
      )}
      {!variant && tour.moreRoutes.length > 0 && (
        <Section heading={moreRoutesHeading(tour, messages)} className={fullWidth}>
          <Variants tour={tour} shared={shared} />
        </Section>
      )}
      {tour.reports && (
        <Section heading={text.sections.reports} className={fullWidth}>
          <RecentReports reports={tour.reports} messages={messages} />
        </Section>
      )}
      {tour.similar.length > 0 && (
        <Section heading={text.sections.similar} className={fullWidth}>
          <SimilarTours tour={tour} messages={messages} />
        </Section>
      )}
    </div>
  );
}

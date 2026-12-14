"use client";

import { useState, type ReactNode } from "react";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { formatHoursMinutes, formatMetres } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Rating } from "@/lib/ratings";
import type { Sourced } from "@/lib/sourced";
import { PAGE_SIZE, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { clockTime } from "@/lib/travel/stop";
import { ExpandableRow } from "./ExpandableRow";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { Tooltip } from "./Tooltip";
import { SortBar, SortHeader } from "./TourSort";
import { ConditionsDetails, WeatherDetails } from "./WeatherDetails";
import { MissingIcon, RatingIcon } from "./WeatherIcons";

/**
 * The matching tours as a table, like UtoTouren's: from sm up one column per value, on
 * phones only the title, with the rest in the details under the chevron. With travel
 * times, the two journeys the travel time adds up show in a tooltip on the travel time
 * (from sm up) or in the details (phones). "Mehr anzeigen" appends the next
 * PAGE_SIZE tours from /api/tours; without JavaScript it is a link to the next page.
 */

const th = "whitespace-nowrap px-4 py-3 text-left font-medium text-rock-600";
const td = "px-4 py-3 align-top text-rock-700";
/** Number columns are right-aligned, so the digits line up. */
const numeric = "whitespace-nowrap text-right tabular-nums";
const wide = "hidden sm:table-cell";

/** A missing value in its column: the grey icon, with why it is missing in a tooltip. */
function Missing({ id, reason, messages }: { id: string; reason: string; messages: Messages }) {
  return (
    <Tooltip id={id} trigger={<MissingIcon label={messages.tour.missing} />}>
      {reason}
    </Tooltip>
  );
}

function metres(value: Sourced<number> | null, messages: Messages) {
  return value ? formatMetres(value.value, messages.intlLocale) : null;
}

function TourTitle({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  return (
    <a
      href={tour.url}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-glacier-600 hover:underline"
    >
      {tour.title}
      <span className="sr-only">
        {" "}
        {messages.tour.onCamptocamp} {messages.common.opensInNewTab}
      </span>
      <svg
        aria-hidden="true"
        className="mb-0.5 ml-1 inline h-3 w-3 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
        />
      </svg>
    </a>
  );
}

/** A rating in its column: the icon, with what it rests on in a tooltip, or why it is missing. */
function RatingCell({
  id,
  rating,
  details,
  messages,
}: {
  id: string;
  rating: Rating | null;
  details: ReactNode;
  messages: Messages;
}) {
  if (rating === null) {
    return <Missing id={id} reason={String(details)} messages={messages} />;
  }
  return (
    <Tooltip id={id} interactive trigger={<RatingIcon rating={rating} label={messages.tour.ratings[rating]} />}>
      {details}
    </Tooltip>
  );
}

function Row({
  tour,
  withTravel,
  withWeather,
  origin,
  messages,
}: {
  tour: TourSummary;
  withTravel: boolean;
  withWeather: boolean;
  origin: string;
  messages: Messages;
}) {
  const text = messages.tour;
  const typeName = text.routeTypes[tour.routeType];
  const travel = tour.travel;
  // [key, label, value or null when Camptocamp doesn't give it]: columns from sm up, the details below sm.
  const values: [string, string, ReactNode][] = [
    ["grade", text.grade, tour.grade?.value.label ?? null],
    ["ascent", text.ascent, metres(tour.ascentM, messages)],
    ["descent", text.descent, metres(tour.descentM, messages)],
    ["highest", text.highestPoint, metres(tour.highestPointM, messages)],
  ];
  const journey = (from: string, departure: number, to: string, arrival: number) =>
    fill(text.journey, {
      from,
      departure: clockTime(departure),
      to,
      arrival: clockTime(arrival),
      duration: formatHoursMinutes(arrival - departure),
    });
  // After each journey: whether there are slower ones arriving earlier or leaving later.
  const others = (count: number, none: string, some: string) => (count === 0 ? none : fill(some, { count }));
  const timetable: [string, string][] = travel
    ? [
        [
          text.outbound,
          `${journey(origin, travel.out.departure, travel.startStop.name, travel.out.arrival)} · ${others(travel.earlierOut, text.earliest, text.earlier)}`,
        ],
        [
          text.return,
          `${journey(travel.endStop.name, travel.back.departure, origin, travel.back.arrival)} · ${others(travel.laterBack, text.latest, text.later)}`,
        ],
      ]
    : [];
  const travelTime = travel ? formatHoursMinutes(travel.minutes) : null;
  const journeys = (
    <dl className="space-y-1">
      {timetable.map(([label, value]) => (
        <div key={label}>
          <dt className="font-medium text-rock-500">{label}</dt>
          <dd className="whitespace-nowrap text-rock-800 tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
  const weather = tour.weather;
  // Why a rating is missing: no forecast for the day, none at the tour's points, or no snow depth.
  let missing = text.noForecastDay;
  if (withWeather) {
    missing = text.noForecastTour;
  }
  let conditionsDetails: ReactNode = missing;
  if (weather?.value.conditions) {
    conditionsDetails = <ConditionsDetails weather={weather} messages={messages} />;
  } else if (weather) {
    conditionsDetails = text.noSnowDepth;
  }
  const ratings: { key: string; label: string; rating: Rating | null; details: ReactNode }[] = [
    {
      key: "weather",
      label: text.weather,
      rating: weather?.value.weather.rating ?? null,
      details: weather ? <WeatherDetails weather={weather} messages={messages} /> : missing,
    },
    {
      key: "conditions",
      label: text.conditions,
      rating: weather?.value.conditions?.rating ?? null,
      details: conditionsDetails,
    },
  ];
  return (
    <ExpandableRow
      id={String(tour.id)}
      colSpan={values.length + (withTravel ? 4 : 3) + ratings.length}
      labels={{
        expand: fill(text.expand, { title: tour.title }),
        collapse: fill(text.collapse, { title: tour.title }),
      }}
      cells={
        <>
          <td className={`${td} ${wide} w-10 pr-0 text-rock-500`}>
            <RouteTypeIcon type={tour.routeType} label={typeName} />
          </td>
          <td className={td}>
            <TourTitle tour={tour} messages={messages} />
          </td>
          {values.map(([key, label, value], index) => (
            <td key={label} className={`${td} ${wide} ${index === 0 ? "whitespace-nowrap" : numeric}`}>
              {value ?? <Missing id={`${key}-${tour.id}`} reason={text.noCamptocampValue} messages={messages} />}
            </td>
          ))}
          {withTravel && (
            <td className={`${td} ${wide} ${numeric}`}>
              {travel ? (
                <Tooltip id={`travel-${tour.id}`} trigger={travelTime}>
                  {journeys}
                </Tooltip>
              ) : (
                <Missing id={`travel-${tour.id}`} reason={text.noConnection} messages={messages} />
              )}
            </td>
          )}
          {ratings.map(({ key, rating, details }) => (
            <td key={key} className={`${td} ${wide} text-center`}>
              <RatingCell id={`${key}-${tour.id}`} rating={rating} details={details} messages={messages} />
            </td>
          ))}
        </>
      }
      details={
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <div>
            <dt className="font-medium text-rock-500">{text.routeType}</dt>
            <dd className="flex items-center gap-1 text-rock-800">
              <RouteTypeIcon type={tour.routeType} />
              {typeName}
            </dd>
          </div>
          {values.map(([, label, value]) => (
            <div key={label} className={value === null ? "col-span-2" : undefined}>
              <dt className="font-medium text-rock-500">{label}</dt>
              <dd className="text-rock-800 tabular-nums">{value ?? text.noCamptocampValue}</dd>
            </div>
          ))}
          {withTravel && (
            <div className={travelTime === null ? "col-span-2" : undefined}>
              <dt className="font-medium text-rock-500">{text.travel}</dt>
              <dd className="text-rock-800 tabular-nums">{travelTime ?? text.noConnection}</dd>
            </div>
          )}
          {timetable.map(([label, value]) => (
            // The journeys are long: they take the whole row.
            <div key={label} className="col-span-2">
              <dt className="font-medium text-rock-500">{label}</dt>
              <dd className="text-rock-800 tabular-nums">{value}</dd>
            </div>
          ))}
          {ratings.map(({ key, label, details }) => (
            <div key={key} className="col-span-2">
              <dt className="font-medium text-rock-500">{label}</dt>
              <dd className="text-rock-800">{details}</dd>
            </div>
          ))}
        </dl>
      }
    />
  );
}

export function TourTable({
  results,
  search,
  messages,
  origin,
  withTravel,
  withWeather,
}: {
  results: TourResults;
  search: TourSearch;
  messages: Messages;
  origin: string;
  withTravel: boolean;
  withWeather: boolean;
}) {
  const text = messages.results;
  const columns = messages.tour;
  // Tours appended by "Mehr anzeigen", and the last page loaded.
  const [more, setMore] = useState<TourSummary[]>([]);
  const [page, setPage] = useState(results.page);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const tours = [...results.tours, ...more];
  const shown = (results.page - 1) * PAGE_SIZE + tours.length;

  async function loadMore() {
    setState("loading");
    try {
      const response = await fetch(`/api/tours${tourSearchQuery(search, page + 1)}`);
      if (!response.ok) {
        throw new Error(`GET /api/tours: ${response.status}`);
      }
      const next = (await response.json()) as TourResults;
      setMore((previous) => [...previous, ...next.tours]);
      setPage(next.page);
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  if (tours.length === 0) {
    return <p className="px-4 py-12 text-center text-sm text-rock-600">{text.none}</p>;
  }
  const sorting = { search, withTravel, withWeather };
  return (
    <>
      <SortBar search={search} withTravel={withTravel} withWeather={withWeather} messages={messages} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">
            {fill(text.shownLong, { shown: results.total, total: results.available })}
          </caption>
          <thead className="hidden border-b border-rock-200 bg-rock-50 sm:table-header-group">
            <tr>
              <SortHeader column="type" className={th} {...sorting}>
                {columns.routeType}
              </SortHeader>
              <SortHeader column="name" className={th} {...sorting}>
                {columns.title}
              </SortHeader>
              <SortHeader column="grade" className={th} {...sorting}>
                {columns.grade}
              </SortHeader>
              <SortHeader column="ascent" className={`${th} text-right`} {...sorting}>
                {columns.ascent}
              </SortHeader>
              <SortHeader column="descent" className={`${th} text-right`} {...sorting}>
                {columns.descent}
              </SortHeader>
              <SortHeader column="highest" className={`${th} text-right`} {...sorting}>
                {columns.highestPoint}
              </SortHeader>
              {withTravel && (
                <SortHeader column="travel" className={`${th} text-right`} {...sorting}>
                  {columns.travel}
                </SortHeader>
              )}
              {/* Without a forecast for the day the columns stay, unsorted, and say why they are empty. */}
              {withWeather ? (
                <>
                  <SortHeader column="weather" className={th} {...sorting}>
                    {columns.weather}
                  </SortHeader>
                  <SortHeader column="conditions" className={th} {...sorting}>
                    {columns.conditions}
                  </SortHeader>
                </>
              ) : (
                <>
                  <th scope="col" className={th}>
                    {columns.weather}
                  </th>
                  <th scope="col" className={th}>
                    {columns.conditions}
                  </th>
                </>
              )}
              <td />
            </tr>
          </thead>
          <tbody>
            {tours.map((tour) => (
              <Row
                key={tour.id}
                tour={tour}
                withTravel={withTravel}
                withWeather={withWeather}
                origin={origin}
                messages={messages}
              />
            ))}
          </tbody>
        </table>
      </div>

      {page < results.pages && (
        <div className="border-t border-rock-200 bg-rock-50 px-4 py-4 text-center">
          {/* A link to the next page, so it works without JavaScript; with JavaScript the
              next rows are appended instead. The visible text is the accessible name. */}
          <a
            href={`/${tourSearchQuery(search, page + 1)}`}
            aria-disabled={state === "loading"}
            onClick={(event) => {
              event.preventDefault();
              if (state !== "loading") {
                void loadMore();
              }
            }}
            className="inline-flex w-full items-center justify-center rounded-md border border-rock-300 bg-surface px-6 py-3 text-sm font-medium text-rock-700 hover:bg-rock-100 sm:w-auto sm:py-2"
          >
            {state === "loading" ? text.loading : fill(text.showMore, { shown, total: results.total })}
          </a>
          {state === "failed" && (
            <p role="alert" className="mt-2 text-sm text-rock-700">
              {text.loadError}
            </p>
          )}
        </div>
      )}
    </>
  );
}

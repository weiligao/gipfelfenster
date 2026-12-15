"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { formatHoursMinutes } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Rating } from "@/lib/ratings";
import { PAGE_SIZE, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { Tooltip } from "./Tooltip";
import { meters, tourRatings } from "./TourDetails";
import { SortBar, SortHeader } from "./TourSort";
import { ratingSummary } from "./WeatherDetails";
import { MissingIcon, RatingIcon } from "./WeatherIcons";

/**
 * The matching tours as a table, like UtoTouren's: from sm up one column per value, on
 * phones only the title. The title opens the tour's page for the day, with its journeys,
 * ratings and waypoints, which can be shared; the cells only have short hints. "Mehr anzeigen"
 * appends the next PAGE_SIZE tours from /api/tours; without JavaScript it is a link to the
 * next page.
 */

const th = "whitespace-nowrap px-4 py-3 text-left font-medium text-rock-600";
const td = "px-4 py-3 align-top text-rock-700";
/** Number columns are right-aligned, so the digits line up. */
const numeric = "whitespace-nowrap text-right tabular-nums";
const wide = "hidden sm:table-cell";

/** A missing value in its column: the gray icon, with why it is missing in a tooltip. */
function Missing({ id, reason, messages }: { id: string; reason: string; messages: Messages }) {
  return (
    <Tooltip id={id} trigger={<MissingIcon label={messages.tour.missing} />}>
      {reason}
    </Tooltip>
  );
}

/** The tour's page for the day: internal, in the same tab. */
function tourPath(id: number, date: string): string {
  return `/tour/${id}?date=${date}`;
}

function TourTitle({ tour, date }: { tour: TourSummary; date: string }) {
  return (
    <Link href={tourPath(tour.id, date)} className="font-medium text-glacier-600 hover:underline">
      {tour.title}
    </Link>
  );
}

/** A rating in its column: the icon, with its main reason in a hint, or why it is missing. */
function RatingCell({
  id,
  rating,
  hint,
  messages,
}: {
  id: string;
  rating: Rating | null;
  hint: string;
  messages: Messages;
}) {
  if (rating === null) {
    return <Missing id={id} reason={hint} messages={messages} />;
  }
  return (
    <Tooltip id={id} trigger={<RatingIcon rating={rating} label={messages.tour.ratings[rating]} />}>
      {hint}
    </Tooltip>
  );
}

function Row({
  tour,
  withTravel,
  withWeather,
  date,
  messages,
}: {
  tour: TourSummary;
  withTravel: boolean;
  withWeather: boolean;
  date: string;
  messages: Messages;
}) {
  const text = messages.tour;
  // [key, value or null when Camptocamp doesn't give it]; columns from sm up.
  const values: [string, ReactNode][] = [
    ["grade", tour.grade?.value.label ?? null],
    ["ascent", meters(tour.ascentM, messages)],
    ["descent", meters(tour.descentM, messages)],
    ["highest", meters(tour.highestPointM, messages)],
  ];
  const travelTime = tour.travel ? formatHoursMinutes(tour.travel.minutes) : null;
  return (
    <tr className="border-b border-rock-200 last:border-b-0">
      <td className={`${td} ${wide} w-10 pr-0 text-rock-500`}>
        <RouteTypeIcon type={tour.routeType} label={text.routeTypes[tour.routeType]} />
      </td>
      <td className={td}>
        <TourTitle tour={tour} date={date} />
      </td>
      {values.map(([key, value], index) => (
        <td key={key} className={`${td} ${wide} ${index === 0 ? "whitespace-nowrap" : numeric}`}>
          {value ?? <Missing id={`${key}-${tour.id}`} reason={text.noCamptocampValue} messages={messages} />}
        </td>
      ))}
      {withTravel && (
        <td className={`${td} ${wide} ${numeric}`}>
          {travelTime ?? <Missing id={`travel-${tour.id}`} reason={text.noConnection} messages={messages} />}
        </td>
      )}
      {tourRatings(tour, withWeather, messages).map(({ key, rated, missing }) => (
        <td key={key} className={`${td} ${wide} text-center`}>
          <RatingCell
            id={`${key}-${tour.id}`}
            rating={rated?.rating ?? null}
            hint={rated ? ratingSummary(rated, messages) : missing}
            messages={messages}
          />
        </td>
      ))}
    </tr>
  );
}

export function TourTable({
  results,
  search,
  messages,
  date,
  withTravel,
  withWeather,
}: {
  results: TourResults;
  search: TourSearch;
  messages: Messages;
  /** The day searched (YYYY-MM-DD), for the links to the tours' pages. */
  date: string;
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
            </tr>
          </thead>
          <tbody>
            {tours.map((tour) => (
              <Row
                key={tour.id}
                tour={tour}
                withTravel={withTravel}
                withWeather={withWeather}
                date={date}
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

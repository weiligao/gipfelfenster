"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { fill, type Messages } from "@/lib/i18n";
import { PAGE_SIZE, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import type { TravelStop } from "@/lib/travel/stop";
import { ExpandableRow } from "./ExpandableRow";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { Tooltip } from "./Tooltip";
import { lastRows, rememberRows } from "./list-place";
import { TourPageLink } from "./TourPageLink";
import { TourDetails, tourValues, widerKeys } from "./TourDetails";
import { TourSources } from "./TourTitle";
import { SortBar, SortHeader } from "./TourSort";
import { RatingValue } from "./WeatherDetails";
import { MissingIcon, RatingIcon } from "./WeatherIcons";

/**
 * The matching tours as a table, like UtoTouren's: from sm up one column per value, on
 * phones only the title. Every row's chevron opens its details: the two journeys the travel
 * time adds up, and the weather and conditions per waypoint (collapsed on phones, where the
 * details also hold the values the columns show from sm up). A rating or missing value opens a short note. "Mehr anzeigen" appends the next
 * PAGE_SIZE tours from /api/tours; without JavaScript it is a link to the next page.
 */

const th = "px-2 py-3 text-left font-medium text-rock-600 xl:px-4 xl:whitespace-nowrap";
const td = "px-2 py-3 align-top text-rock-700 xl:px-4";
/** Number columns are right-aligned, so the digits line up. */
const numeric = "whitespace-nowrap text-right tabular-nums";
const wide = "hidden sm:table-cell";
/** Descent and highest point need 900 px; below that they are in the details. */
const wider = "hidden min-[900px]:table-cell";

/** A missing value in its column: the gray icon, which opens a note on why it is missing. */
function Missing({ id, label, reason, messages }: { id: string; label: string; reason: string; messages: Messages }) {
  return (
    <Tooltip
      id={id}
      look="icon"
      label={label}
      closeLabel={messages.common.close}
      trigger={<MissingIcon label={messages.tour.missing} />}
    >
      {reason}
    </Tooltip>
  );
}

/** A rating in its column: the icon, which opens a note with every reason for it, or with why it is missing. */
function RatingCell({
  id,
  label,
  rated,
  missing,
  messages,
}: {
  id: string;
  label: string;
  rated: ComponentProps<typeof RatingValue>["rated"];
  missing: string;
  messages: Messages;
}) {
  if (!rated) {
    return <Missing id={id} label={label} reason={missing} messages={messages} />;
  }
  return (
    <Tooltip
      id={id}
      look="icon"
      label={label}
      closeLabel={messages.common.close}
      trigger={<RatingIcon rating={rated.rating} label={messages.tour.ratings[rated.rating]} />}
    >
      <RatingValue rated={rated} missing={missing} messages={messages} />
    </Tooltip>
  );
}

function Row({
  tour,
  search,
  withTravel,
  withWeather,
  origin,
  date,
  messages,
}: {
  tour: TourSummary;
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  origin: TravelStop;
  date: string;
  messages: Messages;
}) {
  const text = messages.tour;
  const { typeName, values, noSourceValue, travelTime, noTravel, ratings } = tourValues(tour, withWeather, messages);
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
            {/* One line high and centered in it, level with the row's text. */}
            <span className="flex h-lh items-center">
              <RouteTypeIcon type={tour.routeType} label={typeName} />
            </span>
          </td>
          <td className={td}>
            <TourPageLink
              id={tour.id}
              search={search}
              className="-mt-0.5 inline-block min-h-6 font-medium text-glacier-700 hover:underline"
            >
              {tour.title}
            </TourPageLink>
            <TourSources tour={tour} messages={messages} />
          </td>
          {values.map(([key, label, value], index) => (
            <td
              key={label}
              className={`${td} ${widerKeys.has(key) ? wider : wide} ${index === 0 ? "whitespace-nowrap" : numeric}`}
            >
              {value ?? <Missing id={`${key}-${tour.id}`} label={label} reason={noSourceValue} messages={messages} />}
            </td>
          ))}
          {withTravel && (
            <td className={`${td} ${wide} ${numeric}`}>
              {travelTime ?? (
                <Missing id={`travel-${tour.id}`} label={text.travel} reason={noTravel} messages={messages} />
              )}
            </td>
          )}
          {ratings.map(({ key, label, rated, missing: reason }) => (
            <td key={key} className={`${td} ${wide} text-center`}>
              <RatingCell id={`${key}-${tour.id}`} label={label} rated={rated} missing={reason} messages={messages} />
            </td>
          ))}
        </>
      }
      details={
        <TourDetails
          tour={tour}
          link={
            <TourPageLink
              id={tour.id}
              search={search}
              label={fill(text.allDetailsOf, { title: tour.title })}
              className="inline-block min-h-6 py-1 text-glacier-600 hover:underline"
            >
              {text.allDetails}
            </TourPageLink>
          }
          withTravel={withTravel}
          withWeather={withWeather}
          origin={origin}
          date={date}
          messages={messages}
        />
      }
    />
  );
}

export function TourTable({
  results,
  search,
  messages,
  origin,
  date,
  withTravel,
  withWeather,
}: {
  results: TourResults;
  search: TourSearch;
  messages: Messages;
  /** Where the travel times start, and the day searched (YYYY-MM-DD), for the SBB links. */
  origin: TravelStop;
  date: string;
  withTravel: boolean;
  withWeather: boolean;
}) {
  const text = messages.results;
  const columns = messages.tour;
  // Tours appended by "Mehr anzeigen", and the last page loaded.
  const query = tourSearchQuery(search, results.page);
  // Still there when one comes back from a tour's page; a new search or a page loaded anew starts without them.
  const [kept] = useState(() => lastRows(query));
  const [more, setMore] = useState<TourSummary[]>(kept?.tours ?? []);
  const [page, setPage] = useState(kept?.page ?? results.page);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  // What the status line tells screen readers after "Mehr anzeigen", and the tour to focus.
  const [announcement, setAnnouncement] = useState("");
  // A new object per load, so the effect below runs even when it names the same tour again.
  const [focusTour, setFocusTour] = useState<{ id: number } | null>(null);
  const tbody = useRef<HTMLTableSectionElement>(null);
  // New data since then may have moved a kept one up to the first page.
  const first = new Set(results.tours.map(({ id }) => id));
  const tours = [...results.tours, ...more.filter(({ id }) => !first.has(id))];
  const shown = (results.page - 1) * PAGE_SIZE + tours.length;

  // Focus moves to a tour's title, the first link of the row before its details row: the
  // first added, or the last listed when the last page added none. It would otherwise stay
  // on "Mehr anzeigen", above the new rows, or be lost when the last page removes it.
  useEffect(() => {
    if (focusTour !== null) {
      tbody.current
        ?.querySelector(`[id="tour-details-${focusTour.id}"]`)
        ?.previousElementSibling?.querySelector<HTMLElement>("a")
        ?.focus();
    }
  }, [focusTour]);

  async function loadMore() {
    setState("loading");
    try {
      const response = await fetch(`/api/tours${tourSearchQuery(search, page + 1)}`);
      if (!response.ok) {
        throw new Error(`GET /api/tours: ${response.status}`);
      }
      const next = (await response.json()) as TourResults;
      // The next page is searched now, so when a job published new data since the first
      // page, the order may have shifted: skip tours already listed. One that moved up
      // past the pages loaded is missed until the page is reloaded.
      const listed = new Set(tours.map((tour) => tour.id));
      const added = next.tours.filter((tour) => !listed.has(tour.id));
      setMore([...more, ...added]);
      setPage(next.page);
      rememberRows(query, next.page, [...more, ...added]);
      setState("idle");
      // With the running total, so the text changes on every load: a live region announces
      // only a change, and every full page adds the same number.
      let loaded = text.loaded;
      if (added.length === 0) {
        loaded = text.loadedNone;
      } else if (added.length === 1) {
        loaded = text.loadedOne;
      }
      setAnnouncement(fill(loaded, { count: added.length, shown: shown + added.length, total: results.total }));
      // Nothing new on a page before the last: focus stays on "Mehr anzeigen".
      const last = next.page >= results.pages;
      const focus = added[0] ?? (last ? tours.at(-1) : undefined);
      setFocusTour(focus ? { id: focus.id } : null);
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
              <SortHeader column="descent" className={`${th} ${wider} text-right`} {...sorting}>
                {columns.descent}
              </SortHeader>
              <SortHeader column="highest" className={`${th} ${wider} text-right`} {...sorting}>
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
              <th scope="col" className="w-12">
                <span className="sr-only">{columns.details}</span>
              </th>
            </tr>
          </thead>
          <tbody ref={tbody}>
            {tours.map((tour) => (
              <Row
                key={tour.id}
                tour={tour}
                search={search}
                withTravel={withTravel}
                withWeather={withWeather}
                origin={origin}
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
      {/* Outside the block above, which the last page removes: a live region has to stay in the page. */}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { fill, type Messages } from "@/lib/i18n";
import { apiPath, localePath } from "@/lib/i18n/locale";
import { hasDistance, PAGE_SIZE, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { ClimbValue } from "./ClimbValue";
import { FavoriteButton } from "./FavoriteButton";
import { HiddenTours } from "./HiddenTours";
import { HideButton } from "./HideButton";
import { MissingValue } from "./MissingValue";
import { NoticeMark } from "./NoticeMark";
import { RatingNote } from "./RatingNote";
import { lastRows, rememberRows } from "./list-place";
import { TourPageLink } from "./TourPageLink";
import { hasValue, tourValues } from "./TourDetails";
import { SortBar, SortHeader } from "./TourSort";
import { TitleText } from "./TitleText";
import { leftOutText, noTours } from "./tour-texts";
import { useMarks } from "./useMarks";
import { wordsOf } from "@/lib/search-words";

/**
 * The matching tours as a table, like UtoTouren's: from sm up one column per value, on phones a button that opens
 * the values below the title. The title leads to the tour's page, which has everything else. A rating or missing value opens a short note.
 * "Mehr anzeigen" appends the next PAGE_SIZE tours from /api/tours; without JavaScript it is a link to the next page.
 */

const th = "px-2 py-3 text-left font-medium text-rock-600 xl:px-4 xl:whitespace-nowrap";
const td = "px-2 py-3 align-top text-rock-700 xl:px-4";
/** Number columns are right-aligned, so the digits line up. */
const numeric = "whitespace-nowrap text-right tabular-nums";
const wide = "hidden sm:table-cell";
/**
 * From which width a column has room; below that only the tour's page has the value. Where there is a column for the
 * length, which needs 768 px, target and descent need 1024 instead of 900.
 */
function columnWidth(key: string, withDistance: boolean): string {
  if (key === "distance") {
    return "hidden md:table-cell";
  }
  if (key !== "target" && key !== "descent") {
    return wide;
  }
  return withDistance ? "hidden lg:table-cell" : "hidden min-[900px]:table-cell";
}
/** The columns with text instead of numbers. */
const columnStyles: Partial<Record<string, string>> = { target: "", grade: "whitespace-nowrap" };

function Row({
  tour,
  search,
  withTravel,
  withWeather,
  onHide,
  messages,
}: {
  tour: TourSummary;
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  /** Called before the tour is hidden or shown again; null without the button for it. */
  onHide: (() => void) | null;
  messages: Messages;
}) {
  const text = messages.tour;
  const [open, setOpen] = useState(false);
  const { values, travelTime, noTravel, ratings } = tourValues(tour, withWeather, messages);
  const cells = [
    ...values.map(({ key, label, value, missing, note }) => ({
      key,
      label,
      className: `${columnWidth(key, hasDistance(tour.activity))} ${columnStyles[key] ?? numeric}`,
      content: (id: string) =>
        value === null ? (
          <MissingValue id={id} label={label} reason={missing} messages={messages} />
        ) : (
          <ClimbValue id={id} label={label} value={value} note={note ?? null} messages={messages} />
        ),
    })),
    ...(withTravel
      ? [
          {
            key: "travel",
            label: text.travel,
            className: `${wide} ${numeric}`,
            content: (id: string) =>
              travelTime ?? <MissingValue id={id} label={text.travel} reason={noTravel} messages={messages} />,
          },
        ]
      : []),
    ...ratings.map(({ key, label, rated, shown, missing }) => ({
      key,
      label,
      className: `${wide} text-center`,
      content: (id: string) => (
        <RatingNote id={id} label={label} rated={rated} shown={shown} missing={missing} messages={messages} />
      ),
    })),
  ];
  const details = `tour-${tour.id}-details`;
  return (
    <>
      <tr id={`tour-${tour.id}`} className="border-b border-rock-100 hover:bg-rock-50">
        <td className={`${td} max-sm:py-2 max-sm:pl-4 max-sm:align-middle`}>
          <div className="flex items-center gap-1">
            {/* Not taller than one line of the title, so the title stays level with the other columns. */}
            <div className="-my-1.5 -ml-1.5">
              <FavoriteButton tour={tour} messages={messages} />
            </div>
            <div className="min-w-0">
              {/* Inline, so that the notices' icons follow the last word of a title that wraps; padded to 24 px to tap. */}
              <TourPageLink id={tour.id} search={search} className="py-1 font-medium text-glacier-700 hover:underline">
                <TitleText of={tour} messages={messages} />
              </TourPageLink>
              <NoticeMark id={`notices-${tour.id}`} tour={tour} messages={messages} />
              {tour.leftOutBy.length > 0 && (
                <p className="text-xs text-rock-600">{leftOutText(tour.leftOutBy, messages)}</p>
              )}
            </div>
          </div>
        </td>
        {cells.map(({ key, className, content }) => (
          <td key={key} className={`${td} ${className}`}>
            {content(`${key}-${tour.id}`)}
          </td>
        ))}
        {onHide && (
          <td className={`${wide} py-1.5 pr-2 align-top`}>
            <HideButton tour={tour} onClick={onHide} messages={messages} />
          </td>
        )}
        {/* Phones have no columns: a button opens the values below the title. */}
        <td className="w-11 py-1 pr-2 sm:hidden">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={details}
            aria-label={fill(text.expand, { title: tour.title })}
            onClick={() => setOpen(!open)}
            className="flex size-11 cursor-pointer items-center justify-center rounded text-rock-500 hover:text-rock-800"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m19 9-7 7-7-7" />
            </svg>
          </button>
        </td>
      </tr>
      <tr id={details} hidden={!open} className="border-b border-rock-100 bg-rock-50 sm:hidden">
        <td colSpan={2} className="px-4 py-3">
          {open && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {cells.map(({ key, label, content }) => (
                <div key={key} className={key === "target" ? "col-span-2" : ""}>
                  <dt className="font-medium text-rock-500">{label}</dt>
                  <dd className="flex min-h-6 items-center text-rock-800 tabular-nums [&>button]:has-[svg]:-ml-1">
                    {content(`${key}-${tour.id}-phone`)}
                  </dd>
                </div>
              ))}
              {onHide && (
                <div className="col-span-2 -mx-2">
                  <HideButton isLabeled tour={tour} onClick={onHide} messages={messages} />
                </div>
              )}
            </dl>
          )}
        </td>
      </tr>
    </>
  );
}

export function TourTable({
  results,
  search,
  messages,
  withTravel,
  withWeather,
  withHide,
}: {
  results: TourResults;
  search: TourSearch;
  messages: Messages;
  withTravel: boolean;
  withWeather: boolean;
  /** Signed in, a visitor can hide tours. */
  withHide: boolean;
}) {
  const text = messages.results;
  const columns = messages.tour;
  // Tours appended by "Mehr anzeigen", and the last page loaded.
  // The rows kept have their titles in the page's language.
  const query = apiPath(messages.locale, tourSearchQuery(search, results.page));
  // Still there when one comes back from a tour's page; a new search or a page loaded anew starts without them.
  const [kept] = useState(() => lastRows(query));
  const [more, setMore] = useState<TourSummary[]>(kept?.tours ?? []);
  const [page, setPage] = useState(kept?.page ?? results.page);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  // What the status line tells screen readers after "Mehr anzeigen", and the tour to focus.
  const [announcement, setAnnouncement] = useState("");
  // A new object per load, so the effect below runs even when it names the same tour again.
  const [focusTour, setFocusTour] = useState<{ id: number } | null>(null);
  const table = useRef<HTMLTableElement>(null);
  // New data since then may have moved a kept one up to the first page.
  const first = new Set(results.tours.map(({ id }) => id));
  const marks = useMarks();
  // A search by name has hidden tours, too, and says so.
  const isNamed = wordsOf(search.text).length > 0;
  const tours = [...results.tours, ...more.filter(({ id }) => !first.has(id))].filter(
    ({ id }) => isNamed || marks.get(id) !== "hidden",
  );
  /** Set once a tour was hidden: the tours after the last one loaded have moved up since. */
  const [hasMoved, setHasMoved] = useState(false);
  /** The tour whose row moves once the server has answered, and takes the focus with it. */
  const moving = useRef<number | null>(null);
  const shown = (results.page - 1) * PAGE_SIZE + tours.length;

  // Focus moves to a tour's title, the first link of its row: the first added, or the last listed when the last page added none. It would otherwise stay
  // on "Mehr anzeigen", above the new rows, or be lost when the last page removes it.
  useEffect(() => {
    if (focusTour !== null) {
      table.current?.querySelector(`[id="tour-${focusTour.id}"]`)?.querySelector<HTMLElement>("a")?.focus();
    }
  }, [focusTour]);

  // In a search by name, a tour just hidden goes to those the filters leave out.
  useEffect(() => {
    if (moving.current !== null && document.activeElement === document.body) {
      table.current?.querySelector(`[id="tour-${moving.current}"]`)?.querySelector<HTMLElement>("a")?.focus();
    }
    moving.current = null;
  }, [results]);

  function onHide(tour: TourSummary) {
    setHasMoved(true);
    if (isNamed) {
      moving.current = tour.id;
      return;
    }
    // Its row goes, and with it the button that has the focus.
    const index = tours.indexOf(tour);
    const beside = tours[index + 1] ?? tours[index - 1];
    setFocusTour(beside ? { id: beside.id } : null);
  }

  async function fetchPage(number: number): Promise<TourResults> {
    const response = await fetch(apiPath(messages.locale, `/api/tours${tourSearchQuery(search, number)}`));
    if (!response.ok) {
      throw new Error(`GET /api/tours: ${response.status}`);
    }
    return (await response.json()) as TourResults;
  }

  async function loadMore() {
    setState("loading");
    try {
      const [next, again] = await Promise.all([fetchPage(page + 1), hasMoved ? fetchPage(page) : null]);
      setHasMoved(false);
      // The next page is searched now, so when a job published new data since the first
      // page, the order may have shifted: skip tours already listed. One that moved up
      // past the pages loaded is missed until the page is reloaded.
      const listed = new Set(tours.map((tour) => tour.id));
      const added = [...(again?.tours ?? []), ...next.tours].filter((tour) => !listed.has(tour.id));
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

  const hidden = withHide && results.hidden.length > 0 && (
    <div className="border-t border-rock-200 px-4 py-3 empty:hidden">
      <HiddenTours tours={results.hidden} messages={messages} />
    </div>
  );
  if (tours.length === 0) {
    return (
      <>
        <p className="px-4 py-12 text-center text-sm text-rock-600">{noTours(search, messages)}</p>
        {hidden}
      </>
    );
  }
  const row = (tour: TourSummary) => (
    <Row
      key={tour.id}
      tour={tour}
      search={search}
      withTravel={withTravel}
      withWeather={withWeather}
      onHide={withHide ? () => onHide(tour) : null}
      messages={messages}
    />
  );
  const leftOut = tours.filter(({ leftOutBy }) => leftOutBy.length > 0);
  const sorting = { search, withTravel, withWeather };
  const withGrade = hasValue(search.activity, "grade");
  const withDistance = hasValue(search.activity, "distance");
  return (
    <>
      <SortBar search={search} withTravel={withTravel} withWeather={withWeather} messages={messages} />
      <div className="overflow-x-auto">
        <table ref={table} className="w-full text-sm">
          <caption className="sr-only">
            {fill(text.shownLong, { shown: results.total, total: results.available })}
          </caption>
          <thead className="hidden border-b border-rock-200 bg-rock-50 sm:table-header-group">
            <tr>
              <SortHeader column="name" className={th} {...sorting}>
                {columns.title}
              </SortHeader>
              <SortHeader column="target" className={`${th} ${columnWidth("target", withDistance)}`} {...sorting}>
                {columns.target}
              </SortHeader>
              {withGrade && (
                <SortHeader column="grade" className={th} {...sorting}>
                  {columns.grade}
                </SortHeader>
              )}
              {withDistance && (
                <SortHeader
                  column="distance"
                  className={`${th} ${columnWidth("distance", withDistance)} text-right`}
                  {...sorting}
                >
                  {columns.distance}
                </SortHeader>
              )}
              <SortHeader column="ascent" className={`${th} text-right`} {...sorting}>
                {columns.ascent}
              </SortHeader>
              <SortHeader
                column="descent"
                className={`${th} ${columnWidth("descent", withDistance)} text-right`}
                {...sorting}
              >
                {columns.descent}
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
              {withHide && (
                <th scope="col" className="w-10">
                  <span className="sr-only">{messages.hidden.label}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>{tours.filter(({ leftOutBy }) => leftOutBy.length === 0).map(row)}</tbody>
          {leftOut.length > 0 && (
            <tbody>
              <tr className="border-b border-rock-200 bg-rock-50">
                <th
                  scope="rowgroup"
                  colSpan={6 + Number(withGrade) + Number(withDistance) + Number(withTravel) + Number(withHide)}
                  className="px-2 py-2 text-left font-medium text-rock-700 max-sm:pl-4 xl:px-4"
                >
                  {text.leftOut}
                </th>
              </tr>
              {leftOut.map(row)}
            </tbody>
          )}
        </table>
      </div>

      {page < results.pages && (
        <div className="border-t border-rock-200 bg-rock-50 px-4 py-4 text-center">
          {/* A link to the next page, so it works without JavaScript; with JavaScript the
              next rows are appended instead. The visible text is the accessible name. */}
          <a
            href={localePath(messages.locale, `/${tourSearchQuery(search, page + 1)}`)}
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
      {hidden}
      {/* Outside the block above, which the last page removes: a live region has to stay in the page. */}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

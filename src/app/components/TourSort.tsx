"use client";

import type { ReactNode } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { SORTS, tourSearchQuery, type SortOrder, type TourSearch, type TourSort } from "@/lib/tour-search";
import type { TourActivity } from "@/lib/tours/tour";
import { useMessages } from "./LocaleProvider";
import { useApplySearch } from "./SearchShell";
import { Select } from "./Select";
import { hasValue } from "./TourDetails";

/**
 * Sorting, like a spreadsheet: from sm up each column head is a link that sorts by it,
 * and a second click reverses the order; on phones, where the heads are hidden, a column
 * choice and an order button above the list. Links and the form work without JavaScript.
 */

/** The sort in effect: by a column the day (no travel times, no forecast) or the tour type doesn't have, by name. */
function effectiveSort(search: TourSearch, columns: Columns): { sort: TourSort; order: SortOrder } {
  return available(search.activity, columns).includes(search.sort) ? search : { sort: "name", order: "asc" };
}

/** Which of the day's columns exist: travel time and the ratings need data for the day. */
interface Columns {
  withTravel: boolean;
  withWeather: boolean;
}

function available(activity: TourActivity, { withTravel, withWeather }: Columns): TourSort[] {
  return SORTS.filter(
    (sort) =>
      hasValue(activity, sort) &&
      (withTravel || sort !== "travel") &&
      (withWeather || (sort !== "weather" && sort !== "conditions")),
  );
}

function sortQuery(search: TourSearch, sort: TourSort, order: SortOrder) {
  return tourSearchQuery({ ...search, sort, order, page: 1 });
}

function Arrow({ order, active }: { order: SortOrder; active: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`h-3.5 w-3.5 shrink-0 ${active ? "text-rock-800" : "text-rock-300 opacity-0 group-hover:opacity-100"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {order === "asc" ? <path d="M8 13V3m-4 4 4-4 4 4" /> : <path d="M8 3v10m-4-4 4 4 4-4" />}
    </svg>
  );
}

/** A column head that sorts by its column; `aria-sort` tells screen readers the current order. */
export function SortHeader({
  column,
  search,
  withTravel,
  withWeather,
  className,
  children,
}: {
  column: TourSort;
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  className: string;
  children: ReactNode;
}) {
  const apply = useApplySearch();
  const current = effectiveSort(search, { withTravel, withWeather });
  const active = current.sort === column;
  const next: SortOrder = active && current.order === "asc" ? "desc" : "asc";
  const href = localePath(useMessages().locale, `/${sortQuery(search, column, next)}`);
  const right = className.includes("text-right");
  let ariaSort: "ascending" | "descending" | undefined;
  if (active) {
    ariaSort = current.order === "asc" ? "ascending" : "descending";
  }
  return (
    <th scope="col" className={className} aria-sort={ariaSort}>
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault();
          apply(sortQuery(search, column, next));
        }}
        className={`group inline-flex items-center gap-1 hover:text-rock-800 ${right ? "flex-row-reverse" : ""} ${active ? "text-rock-800" : ""}`}
      >
        {children}
        <Arrow order={active ? current.order : "asc"} active={active} />
      </a>
    </th>
  );
}

/** Phones: the column to sort by and a button that reverses the order. */
export function SortBar({
  search,
  withTravel,
  withWeather,
  messages,
}: {
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
}) {
  const apply = useApplySearch();
  const text = messages.sort;
  const columns = messages.tour;
  const labels: Record<TourSort, string> = {
    name: columns.title,
    grade: columns.grade,
    distance: columns.distance,
    ascent: columns.ascent,
    descent: columns.descent,
    target: columns.targetElevation,
    travel: columns.travel,
    weather: columns.weather,
    conditions: columns.conditions,
  };
  const current = effectiveSort(search, { withTravel, withWeather });
  const sorts = available(search.activity, { withTravel, withWeather });
  const reversed: SortOrder = current.order === "asc" ? "desc" : "asc";
  // Without JavaScript the form sends the other parameters along as they are.
  const others = [...new URLSearchParams(tourSearchQuery(search)).entries()].filter(
    ([key]) => key !== "sort" && key !== "order",
  );
  return (
    <form
      method="get"
      action={localePath(messages.locale, "/")}
      className="flex items-center justify-end gap-2 border-b border-rock-200 px-4 py-2 sm:hidden"
    >
      {others.map(([key, value], index) => (
        <input key={`${key}-${index}`} type="hidden" name={key} value={value} />
      ))}
      <label htmlFor="sort" className="text-[13px] font-semibold text-rock-700">
        {text.label}
      </label>
      <Select
        id="sort"
        name="sort"
        value={current.sort}
        onChange={(event) => {
          const sort = SORTS.find((candidate) => candidate === event.target.value) ?? "travel";
          apply(sortQuery(search, sort, "asc"));
        }}
      >
        {sorts.map((sort) => (
          <option key={sort} value={sort}>
            {labels[sort]}
          </option>
        ))}
      </Select>
      <a
        href={localePath(messages.locale, `/${sortQuery(search, current.sort, reversed)}`)}
        onClick={(event) => {
          event.preventDefault();
          apply(sortQuery(search, current.sort, reversed));
        }}
        aria-label={fill(text.toggle, { order: current.order === "asc" ? text.ascending : text.descending })}
        className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md border border-rock-200 bg-surface text-rock-800 hover:border-rock-300"
      >
        <Arrow order={current.order} active />
      </a>
      <noscript>
        <button type="submit" className="rounded-md bg-accent px-3 py-1 text-sm font-semibold text-white">
          {text.apply}
        </button>
      </noscript>
    </form>
  );
}

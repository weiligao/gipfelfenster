"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { TOUR_ACTIVITIES, type RouteType, type TourActivity } from "@/lib/tours/tour";
import { formatDay, formatNumber } from "@/lib/format";
import { gradeGroups } from "@/lib/grades";
import { fill, type Messages } from "@/lib/i18n";
import { ORIGINS } from "@/lib/travel/origins";
import type { TravelStop } from "@/lib/travel/stop";
import {
  ACTIVITIES,
  ASCENT_BOUNDS,
  GRADE_PARAM,
  GRADE_SCALE,
  MIN_RATINGS,
  nextDay,
  parseTourSearch,
  RANGE_PARAMS,
  ROUTE_TYPES,
  tourSearchQuery,
  TRAVEL_BOUNDS,
  type MinRating,
  type RangeBounds,
  type TourSearch,
} from "@/lib/tour-search";
import { Tooltip } from "./Tooltip";
import { CALCULATIONS_PATH } from "./WeatherDetails";
import { RangeField } from "./RangeField";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { StationField } from "./StationField";
import { useApplySearch } from "./SearchShell";
import { useRememberedFilters } from "./useRememberedFilters";

/**
 * The results header and the filters, laid out like UtoTouren's: the heading, a "Filter"
 * button that collapses the panel, and the count. The four most used filters are always
 * in the panel (date, activity, travel time, grade); the rest sit behind "Erweiterte
 * Filter". A change updates the URL shortly after (the server renders the results);
 * without JavaScript it is a plain GET form.
 */

type Span = { min: number; max: number };

interface State {
  date: string;
  /** The station travel starts from; null for the default. */
  from: string | null;
  activity: TourActivity;
  grades: Record<TourActivity, string[]>;
  routeTypes: RouteType[];
  /** The travel slider; its top end means no limit. */
  travelHours: number;
  ascentM: Span;
  hideUnknown: boolean;
  withReports: boolean;
  minWeather: MinRating;
  minConditions: MinRating;
}

function fromSearch(search: TourSearch, tomorrow: string): State {
  return {
    date: search.date ?? tomorrow,
    from: search.from,
    activity: search.activity,
    grades: Object.fromEntries(
      TOUR_ACTIVITIES.map((activity) => [
        activity,
        activity === search.activity ? search.grades.map((grade) => grade.label) : [],
      ]),
    ) as Record<TourActivity, string[]>,
    routeTypes: search.routeTypes,
    travelHours: search.travelHours ?? TRAVEL_BOUNDS.max,
    ascentM: { min: search.ascentM.min ?? ASCENT_BOUNDS.min, max: search.ascentM.max ?? ASCENT_BOUNDS.max },
    hideUnknown: search.hideUnknown,
    withReports: search.withReports,
    minWeather: search.minWeather,
    minConditions: search.minConditions,
  };
}

/** The search the filters ask for; the table header sets the order (`sort`). */
function toSearch(state: State, tomorrow: string, sort: Pick<TourSearch, "sort" | "order">): TourSearch {
  const chosen = new Set(state.grades[state.activity]);
  return {
    date: state.date === tomorrow ? null : state.date,
    from: state.from,
    activity: state.activity,
    grades: gradeGroups(GRADE_SCALE[state.activity]).filter((group) => chosen.has(group.label)),
    routeTypes: ROUTE_TYPES.filter((type) => state.routeTypes.includes(type)),
    travelHours: state.travelHours < TRAVEL_BOUNDS.max ? state.travelHours : null,
    ascentM: {
      min: state.ascentM.min > ASCENT_BOUNDS.min ? state.ascentM.min : null,
      max: state.ascentM.max < ASCENT_BOUNDS.max ? state.ascentM.max : null,
    },
    hideUnknown: state.hideUnknown,
    withReports: state.withReports,
    minWeather: state.minWeather,
    minConditions: state.minConditions,
    sort: sort.sort,
    order: sort.order,
    page: 1,
  };
}

function parseQuery(query: string): TourSearch {
  const params = new URLSearchParams(query);
  return parseTourSearch(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])));
}

const chip =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rock-200 bg-surface px-2.5 py-1 text-xs font-medium text-rock-700 transition-colors hover:border-rock-300 hover:bg-rock-50 has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600";
/**
 * The grade chips of the chosen activity only, also without JavaScript: the checked activity
 * radio shows its row. Written out in full so Tailwind finds the classes. The radios' ids use
 * hyphens: Tailwind reads an underscore in a selector as a space.
 */
const GRADE_ROW_CLASS: Record<TourActivity, string> = {
  skitouring: "hidden group-has-[#activity-skitouring:checked]:block",
  snowshoeing: "hidden group-has-[#activity-snowshoeing:checked]:block",
  hiking: "hidden group-has-[#activity-hiking:checked]:block",
  via_ferrata: "hidden group-has-[#activity-via-ferrata:checked]:block",
  mountaineering: "hidden group-has-[#activity-mountaineering:checked]:block",
  rock_climbing: "hidden group-has-[#activity-rock-climbing:checked]:block",
  ice_climbing: "hidden group-has-[#activity-ice-climbing:checked]:block",
  mountain_biking: "hidden group-has-[#activity-mountain-biking:checked]:block",
};

/** A grade chip's text: the mountain bike groups are named in the UI language, other grades as they are. */
function gradeGroupName(label: string, names: Record<string, string>): string {
  return Object.hasOwn(names, label) ? (names[label] ?? label) : label;
}

const select = "rounded-md border border-rock-200 bg-surface px-2 py-1 text-sm text-rock-800 hover:border-rock-300";

function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`h-4 w-4 transition-transform ${className}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

/** A label on the left and its controls on the right, as UtoTouren's FilterRow. */
/** An on/off switch named by its visible text (WCAG 2.5.3), as in UtoTouren. */
function Switch({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex cursor-pointer items-center gap-2 self-start rounded-full text-sm text-rock-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-glacier-500 focus-visible:ring-offset-2"
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-accent" : "bg-rock-300"}`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`}
        />
      </span>
      <span>{children}</span>
    </button>
  );
}

function FilterRow({
  id,
  label,
  extra,
  children,
}: {
  id: string;
  label: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="grid grid-cols-1 items-start gap-x-4 gap-y-1.5 sm:grid-cols-[130px_1fr]"
    >
      <div className="flex items-center gap-1.5 sm:pt-1">
        <span id={id} className="text-[13px] font-semibold text-rock-700">
          {label}
        </span>
        {extra}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-1 py-1">{children}</div>
    </div>
  );
}

/** A filter's title with a short note on what it measures, and a link to the details. */
function NoteTitle({ id, title, note, messages }: { id: string; title: string; note: string; messages: Messages }) {
  return (
    <Tooltip id={id} interactive label={title} closeLabel={messages.common.close} align="start" trigger={title}>
      <p>{note}</p>
      <p className="mt-1">
        <Link href={CALCULATIONS_PATH} className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800">
          {messages.filters.moreInfo}
        </Link>
      </p>
    </Tooltip>
  );
}

function rangeSummary(value: Span, bounds: RangeBounds, format: (n: number) => string, text: Messages["filters"]) {
  const low = value.min > bounds.min;
  const high = value.max < bounds.max;
  if (low && high) {
    return fill(text.between, { min: format(value.min), max: format(value.max) });
  }
  if (low) {
    return fill(text.atLeast, { value: format(value.min) });
  }
  if (high) {
    return fill(text.atMost, { value: format(value.max) });
  }
  return text.any;
}

export function Filters({
  search,
  origin,
  counts,
  messages,
  today,
  dates,
}: {
  search: TourSearch;
  /** The station travel starts from, with its name. */
  origin: TravelStop;
  /** Matching tours, and all tours of the activity. */
  counts: { shown: number; total: number };
  messages: Messages;
  /** Today in Switzerland, YYYY-MM-DD. */
  today: string;
  /** The dates the date filter offers. */
  dates: readonly string[];
  /** Whether the results include travel times. */
}) {
  const text = messages.filters;
  const results = messages.results;
  const tomorrow = nextDay(today);
  const apply = useApplySearch();
  const [state, setState] = useState(() => fromSearch(search, tomorrow));
  const [open, setOpen] = useState(true);
  // Erweiterte Filter start open when something in them is set.
  const [advancedOpen, setAdvancedOpen] = useState(
    () =>
      search.routeTypes.length > 0 ||
      search.ascentM.min !== null ||
      search.ascentM.max !== null ||
      !search.hideUnknown ||
      search.withReports,
  );
  const order = { sort: search.sort, order: search.order };
  const target = tourSearchQuery(toSearch(state, tomorrow, order));
  // The URL's search as the filters would write it: a URL that only spells out defaults (tomorrow's
  // date, the longest travel time) or lists values in another order is no change, and stays as it is.
  // Rewriting it would render the table again and close the tour the user just opened.
  const current = tourSearchQuery(toSearch(fromSearch(search, tomorrow), tomorrow, order));

  // Apply a change once the user pauses (sliders change on every step).
  useEffect(() => {
    if (target === current) {
      return undefined;
    }
    const timer = setTimeout(() => apply(target), 300);
    return () => clearTimeout(timer);
  }, [target, current, apply]);

  // Back and forward change the URL without this component: follow it.
  useEffect(() => {
    const follow = () => setState(fromSearch(parseQuery(window.location.search), tomorrow));
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [tomorrow]);

  const restore = useCallback(
    (query: string) => {
      // Stored filters may hold parameters that no longer exist: keep what still parses.
      const restored = fromSearch(parseQuery(query), tomorrow);
      const parsed = parseQuery(query);
      const normalized = tourSearchQuery(toSearch(restored, tomorrow, { sort: parsed.sort, order: parsed.order }));
      setState(restored);
      apply(normalized);
      return normalized;
    },
    [apply, tomorrow],
  );
  useRememberedFilters(target, restore);

  const update = (change: Partial<State>) => setState((previous) => ({ ...previous, ...change }));
  const number = (value: number) => formatNumber(value, messages.intlLocale);
  const hours = (value: number) => fill(text.hoursUnit, { value: number(value) });
  const meters = (value: number) => fill(text.metersUnit, { value: number(value) });
  const travel = (value: number) => (value < TRAVEL_BOUNDS.max ? hours(value) : text.travelAny);
  const dayLabel = (date: string) => {
    const day = formatDay(date, messages.intlLocale);
    if (date === today) {
      return `${text.today}, ${day}`;
    }
    return date === tomorrow ? `${text.tomorrow}, ${day}` : day;
  };

  // What is set behind "Erweiterte Filter", each with the change that clears it.
  const advanced: { label: string; clear: Partial<State> }[] = [];
  for (const type of state.routeTypes) {
    advanced.push({
      label: messages.tour.routeTypes[type],
      clear: { routeTypes: state.routeTypes.filter((other) => other !== type) },
    });
  }
  if (state.ascentM.min > ASCENT_BOUNDS.min || state.ascentM.max < ASCENT_BOUNDS.max) {
    advanced.push({
      label: `${text.ascent} ${rangeSummary(state.ascentM, ASCENT_BOUNDS, meters, text)}`,
      clear: { ascentM: { min: ASCENT_BOUNDS.min, max: ASCENT_BOUNDS.max } },
    });
  }
  if (!state.hideUnknown) {
    advanced.push({ label: text.showUnknown, clear: { hideUnknown: true } });
  }
  if (state.withReports) {
    advanced.push({ label: text.withReports, clear: { withReports: false } });
  }
  // "Gut" is the default: only a looser limit counts as set.
  if (state.minWeather !== "good") {
    advanced.push({
      label: fill(text.chip, { label: messages.tour.weather, value: text.minRatings[state.minWeather] }),
      clear: { minWeather: "good" },
    });
  }
  if (state.minConditions !== "good") {
    advanced.push({
      label: fill(text.chip, { label: messages.tour.conditions, value: text.minRatings[state.minConditions] }),
      clear: { minConditions: "good" },
    });
  }
  const active =
    advanced.length +
    (state.grades[state.activity].length > 0 ? 1 : 0) +
    (state.travelHours < TRAVEL_BOUNDS.max ? 1 : 0);

  return (
    <div>
      <div className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="results-title" className="text-lg font-semibold text-rock-800">
          {results.heading}
        </h2>
        <div className="flex items-center justify-between gap-4 sm:justify-end sm:gap-12">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="filter-panel"
            onClick={() => setOpen((value) => !value)}
            className="flex cursor-pointer items-center gap-1.5 text-sm text-rock-500 hover:text-rock-700"
          >
            <Chevron className={open ? "rotate-180" : ""} />
            <span>{text.title}</span>
            {active > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] leading-none font-bold text-white"
                >
                  {active}
                </span>
                <span className="sr-only">({fill(text.activeCount, { count: active })})</span>
              </>
            )}
          </button>
          <span
            aria-live="polite"
            title={fill(results.shownLong, counts)}
            className="text-sm text-rock-500 tabular-nums"
          >
            <span aria-hidden="true" className="sm:hidden">
              {fill(results.shownShort, counts)}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              {fill(results.shownLong, counts)}
            </span>
            <span className="sr-only">{fill(results.shownLong, counts)}</span>
          </span>
        </div>
      </div>

      <form
        method="get"
        action="/"
        aria-label={text.title}
        onSubmit={(event) => {
          event.preventDefault();
          apply(target);
        }}
        className="group"
      >
        <div
          id="filter-panel"
          hidden={!open}
          className="flex flex-col gap-4 border-t border-rock-100 bg-rock-50/60 px-6 py-4"
        >
          <FilterRow
            id="filter-station"
            label={<NoteTitle id="station-note" title={text.station} note={text.stationNote} messages={messages} />}
          >
            <StationField
              // A new station from the server (or back and forward) starts the field over.
              key={origin.id}
              station={origin}
              text={{ label: text.stationLabel, clear: text.stationClear, none: text.stationNone }}
              onPick={(stop) => update({ from: stop.id === ORIGINS[0].id ? null : stop.id })}
            />
          </FilterRow>

          <FilterRow id="filter-date" label={text.date}>
            <select
              name="date"
              aria-label={text.date}
              value={state.date}
              onChange={(event) => update({ date: event.target.value })}
              className={select}
            >
              {dates.map((date) => (
                <option key={date} value={date}>
                  {dayLabel(date)}
                </option>
              ))}
            </select>
          </FilterRow>

          <FilterRow id="filter-activity" label={text.activity}>
            {ACTIVITIES.map((activity) => (
              <label key={activity} className={chip}>
                <input
                  type="radio"
                  name="activity"
                  id={`activity-${activity.replaceAll("_", "-")}`}
                  value={activity}
                  checked={state.activity === activity}
                  onChange={() => update({ activity })}
                  className="sr-only"
                />
                {text.activities[activity]}
              </label>
            ))}
          </FilterRow>

          <FilterRow
            id="filter-travel"
            label={<NoteTitle id="travel-note" title={text.travel} note={text.travelNote} messages={messages} />}
          >
            <div className="flex w-full max-w-sm flex-col gap-1">
              <span className="text-sm text-rock-800 tabular-nums">{travel(state.travelHours)}</span>
              <input
                type="range"
                name="travelMax"
                aria-label={text.travelLimit}
                aria-valuetext={travel(state.travelHours)}
                min={TRAVEL_BOUNDS.min}
                max={TRAVEL_BOUNDS.max}
                step={TRAVEL_BOUNDS.step}
                value={state.travelHours}
                onChange={(event) => update({ travelHours: Number(event.target.value) })}
                className="h-6 w-full cursor-pointer accent-accent"
              />
            </div>
          </FilterRow>

          {ACTIVITIES.map((activity) => (
            <div key={activity} className={GRADE_ROW_CLASS[activity]}>
              <FilterRow id={`filter-grade-${activity}`} label={text.grade}>
                {gradeGroups(GRADE_SCALE[activity]).map((group) => (
                  <label key={group.label} className={chip}>
                    <input
                      type="checkbox"
                      name={GRADE_PARAM[activity]}
                      value={group.label}
                      checked={state.grades[activity].includes(group.label)}
                      onChange={(event) =>
                        update({
                          grades: {
                            ...state.grades,
                            [activity]: event.target.checked
                              ? [...state.grades[activity], group.label]
                              : state.grades[activity].filter((label) => label !== group.label),
                          },
                        })
                      }
                      className="sr-only"
                    />
                    {gradeGroupName(group.label, text.gradeGroups)}
                  </label>
                ))}
              </FilterRow>
            </div>
          ))}

          <div className="border-t border-rock-100 pt-4">
            <button
              type="button"
              aria-expanded={advancedOpen}
              aria-controls="advanced-filters"
              onClick={() => setAdvancedOpen((value) => !value)}
              className="inline-flex min-h-6 cursor-pointer items-center gap-2 text-sm font-medium text-rock-700 hover:text-rock-900"
            >
              {text.advanced}
              {advanced.length > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-2 text-[11px] font-bold text-white"
                  >
                    {advanced.length}
                  </span>
                  <span className="sr-only">({fill(text.advancedCount, { count: advanced.length })})</span>
                </>
              )}
              <Chevron className={advancedOpen ? "rotate-180" : ""} />
            </button>

            <div id="advanced-filters" hidden={!advancedOpen} className="mt-4 flex flex-col gap-4">
              <Switch checked={!state.hideUnknown} onChange={(on) => update({ hideUnknown: !on })}>
                {text.showUnknown}
              </Switch>
              <Switch checked={state.withReports} onChange={(on) => update({ withReports: on })}>
                {text.withReports}
              </Switch>

              <FilterRow id="filter-type" label={text.routeType}>
                {ROUTE_TYPES.map((type) => (
                  <label key={type} className={chip}>
                    <input
                      type="checkbox"
                      name="type"
                      value={type}
                      checked={state.routeTypes.includes(type)}
                      onChange={(event) =>
                        update({
                          routeTypes: event.target.checked
                            ? [...state.routeTypes, type]
                            : state.routeTypes.filter((other) => other !== type),
                        })
                      }
                      className="sr-only"
                    />
                    <RouteTypeIcon type={type} />
                    {messages.tour.routeTypes[type]}
                  </label>
                ))}
              </FilterRow>

              <FilterRow id="filter-ascent" label={text.ascent}>
                <RangeField
                  names={RANGE_PARAMS.ascentM}
                  labels={{
                    min: fill(text.rangeFrom, { label: text.ascent }),
                    max: fill(text.rangeTo, { label: text.ascent }),
                  }}
                  bounds={ASCENT_BOUNDS}
                  value={state.ascentM}
                  onChange={(value) => update({ ascentM: value })}
                  format={meters}
                  summary={rangeSummary(state.ascentM, ASCENT_BOUNDS, meters, text)}
                />
              </FilterRow>

              {(["minWeather", "minConditions"] as const).map((key) => {
                const isWeather = key === "minWeather";
                const param = isWeather ? "weather" : "conditions";
                return (
                  <FilterRow
                    key={key}
                    id={`filter-${param}`}
                    label={
                      <NoteTitle
                        id={`${param}-note`}
                        title={isWeather ? text.weather : text.conditions}
                        note={isWeather ? text.weatherNote : text.conditionsNote}
                        messages={messages}
                      />
                    }
                  >
                    {MIN_RATINGS.map((min) => (
                      <label key={min} className={chip}>
                        <input
                          type="radio"
                          name={param}
                          value={min}
                          checked={state[key] === min}
                          onChange={() => update({ [key]: min })}
                          className="sr-only"
                        />
                        {text.minRatings[min]}
                      </label>
                    ))}
                  </FilterRow>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-rock-100 pt-4">
            {advanced.map((filter) => (
              <button
                key={filter.label}
                type="button"
                aria-label={fill(text.remove, { label: filter.label })}
                onClick={() => update(filter.clear)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-medium text-rock-800 hover:border-accent"
              >
                {filter.label}
                <span aria-hidden="true">✕</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setState({
                  ...fromSearch(parseTourSearch({ activity: state.activity }), tomorrow),
                  date: state.date,
                  from: state.from,
                })
              }
              className="min-h-6 cursor-pointer px-1 text-sm font-medium text-glacier-600 underline-offset-4 hover:underline"
            >
              {text.reset}
            </button>
            <noscript>
              <button type="submit" className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-white">
                {text.apply}
              </button>
            </noscript>
          </div>
        </div>
      </form>
    </div>
  );
}

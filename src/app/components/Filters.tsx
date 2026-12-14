"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { TourActivity } from "@/lib/catalogue/camptocamp";
import { formatDay, formatNumber } from "@/lib/format";
import { gradeGroups } from "@/lib/grades";
import { fill, type Messages } from "@/lib/i18n";
import {
  ACTIVITIES,
  ASCENT_BOUNDS,
  BUFFER_CHOICES,
  DEFAULT_BUFFER_PERCENT,
  DEFAULT_LEAVE_FROM,
  formatTime,
  GRADE_PARAM,
  GRADE_SCALE,
  HOME_CHOICES,
  HOURS_BOUNDS,
  LEAVE_CHOICES,
  nextDay,
  nextWeekend,
  parseTourSearch,
  RANGE_PARAMS,
  tourSearchQuery,
  TRAVEL_BOUNDS,
  type RangeBounds,
  type TourSearch,
  type TourSort,
} from "@/lib/tour-search";
import { clockTime } from "@/lib/travel/sbb-link";
import { ExternalLink } from "./ExternalLink";
import { InfoButton } from "./InfoButton";
import { RangeField } from "./RangeField";
import { useApplySearch } from "./SearchShell";
import { useRememberedFilters } from "./useRememberedFilters";

/**
 * The filters (docs/ARCHITECTURE.md, "Filters"). Everything that narrows the list is a
 * filter: the four most used are always visible (day, activity, travel time, grade), the
 * rest sit behind "Erweiterte Filter". Values that differ from the default show as chips
 * that remove them. A change updates the URL shortly after (the server renders the
 * results); without JavaScript it is a plain GET form.
 */

interface State {
  date: string;
  activity: TourActivity;
  grades: Record<TourActivity, string[]>;
  /** The travel slider; its top end means no limit. */
  travelHours: number;
  hours: { min: number; max: number };
  ascentM: { min: number; max: number };
  bufferPercent: number;
  hideUnknown: boolean;
  leaveFrom: number;
  homeBy: number | null;
  sort: TourSort;
}

type Span = { min: number; max: number };

function fromSearch(search: TourSearch, tomorrow: string): State {
  const ends = (range: TourSearch["hours"], bounds: RangeBounds): Span => ({
    min: range.min ?? bounds.min,
    max: range.max ?? bounds.max,
  });
  return {
    date: search.date ?? tomorrow,
    activity: search.activity,
    grades: {
      skitouring: [],
      snowshoeing: [],
      [search.activity]: search.grades.map((grade) => grade.label),
    },
    travelHours: search.travelHours ?? TRAVEL_BOUNDS.max,
    hours: ends(search.hours, HOURS_BOUNDS),
    ascentM: ends(search.ascentM, ASCENT_BOUNDS),
    bufferPercent: search.bufferPercent,
    hideUnknown: search.hideUnknown,
    leaveFrom: search.leaveFrom,
    homeBy: search.homeBy,
    sort: search.sort,
  };
}

function toSearch(state: State, tomorrow: string): TourSearch {
  const open = (value: Span, bounds: RangeBounds) => ({
    min: value.min > bounds.min ? value.min : null,
    max: value.max < bounds.max ? value.max : null,
  });
  const chosen = new Set(state.grades[state.activity]);
  return {
    date: state.date === tomorrow ? null : state.date,
    activity: state.activity,
    grades: gradeGroups(GRADE_SCALE[state.activity]).filter((group) => chosen.has(group.label)),
    travelHours: state.travelHours < TRAVEL_BOUNDS.max ? state.travelHours : null,
    hours: open(state.hours, HOURS_BOUNDS),
    ascentM: open(state.ascentM, ASCENT_BOUNDS),
    bufferPercent: state.bufferPercent,
    hideUnknown: state.hideUnknown,
    leaveFrom: state.leaveFrom,
    homeBy: state.homeBy,
    sort: state.sort,
    page: 1,
  };
}

function parseQuery(query: string): TourSearch {
  const params = new URLSearchParams(query);
  return parseTourSearch(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])));
}

const MUNTER_URL = "https://expedtribe.com/berechnung-tourenzeit-werner-munter-methode/";

/** The duration note, with "{formula}" as a link to an explanation of the Munter method. */
function DurationNote({ text }: { text: Messages["filters"] }) {
  const [before, after = ""] = text.durationNote.split("{formula}");
  return (
    <>
      {before}
      <ExternalLink href={MUNTER_URL}>{text.formula}</ExternalLink>
      {after}
    </>
  );
}

const chipBase =
  "inline-flex min-h-8 cursor-pointer items-center rounded-full border border-rock-200 bg-surface px-3 text-sm font-medium text-rock-700 hover:border-rock-300";
const chip = `${chipBase} has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600`;
const chipButton = `${chipBase} aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white`;
const select = "min-h-8 rounded-md border border-rock-200 bg-surface px-2 text-sm text-rock-800 hover:border-rock-300";

function FilterRow({
  id,
  label,
  extra,
  children,
}: {
  id: string;
  label: string;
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
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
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

const isSet = (value: Span, bounds: RangeBounds) => value.min > bounds.min || value.max < bounds.max;

/**
 * The header of the results card and the filters: the heading with the origin, how many
 * tours fit, the four main filters, "Erweiterte Filter", the chips of what is set there,
 * and the sort order.
 */
export function Filters({
  search,
  counts,
  messages,
  today,
  dates,
  origin,
  withTravel,
}: {
  search: TourSearch;
  /** Matching tours, and tours of the activity in the catalogue. */
  counts: { shown: number; total: number };
  messages: Messages;
  /** Today in Switzerland, YYYY-MM-DD. */
  today: string;
  /** The dates the day filter offers. */
  dates: readonly string[];
  origin: string;
  /** Whether the results include the day by public transport. */
  withTravel: boolean;
}) {
  const text = messages.filters;
  const results = messages.results;
  const tomorrow = nextDay(today);
  const apply = useApplySearch();
  const [state, setState] = useState(() => fromSearch(search, tomorrow));
  const current = tourSearchQuery({ ...search, page: 1 });
  const target = tourSearchQuery(toSearch(state, tomorrow));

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
      setState(fromSearch(parseQuery(query), tomorrow));
      apply(query);
    },
    [apply, tomorrow],
  );
  useRememberedFilters(target, restore);

  const update = (change: Partial<State>) => setState((previous) => ({ ...previous, ...change }));
  const number = (value: number) => formatNumber(value, messages.intlLocale);
  const hours = (value: number) => fill(text.hoursUnit, { value: number(value) });
  const metres = (value: number) => fill(text.metresUnit, { value: number(value) });
  const dayLabel = (date: string) => {
    if (date === today) {
      return text.today;
    }
    return date === tomorrow ? text.tomorrow : formatDay(date, messages.intlLocale);
  };
  const quickDays = [tomorrow, ...nextWeekend(today)].filter(
    (date, i, all) => all.indexOf(date) === i && dates.includes(date),
  );

  // What is set behind "Erweiterte Filter", each with the change that clears it.
  const advanced: { label: string; clear: Partial<State> }[] = [];
  if (isSet(state.ascentM, ASCENT_BOUNDS)) {
    advanced.push({
      label: `${text.ascent} ${rangeSummary(state.ascentM, ASCENT_BOUNDS, metres, text)}`,
      clear: { ascentM: { min: ASCENT_BOUNDS.min, max: ASCENT_BOUNDS.max } },
    });
  }
  if (isSet(state.hours, HOURS_BOUNDS)) {
    advanced.push({
      label: `${text.duration} ${rangeSummary(state.hours, HOURS_BOUNDS, hours, text)}`,
      clear: { hours: { min: HOURS_BOUNDS.min, max: HOURS_BOUNDS.max } },
    });
  }
  if (state.bufferPercent !== DEFAULT_BUFFER_PERCENT) {
    advanced.push({
      label: `${text.buffer} ${state.bufferPercent}`,
      clear: { bufferPercent: DEFAULT_BUFFER_PERCENT },
    });
  }
  if (state.hideUnknown) {
    advanced.push({ label: text.hideUnknown, clear: { hideUnknown: false } });
  }
  if (state.leaveFrom !== DEFAULT_LEAVE_FROM) {
    advanced.push({
      label: `${text.leaveFrom} ${formatTime(state.leaveFrom)}`,
      clear: { leaveFrom: DEFAULT_LEAVE_FROM },
    });
  }
  if (state.homeBy !== null) {
    advanced.push({ label: `${text.homeBy} ${clockTime(state.homeBy)}`, clear: { homeBy: null } });
  }

  const count = withTravel ? fill(results.fitting, { shown: counts.shown }) : fill(results.shownLong, counts);
  const travel = (value: number) => (value < TRAVEL_BOUNDS.max ? hours(value) : text.travelAny);

  return (
    <div className="border-b border-rock-200">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-4">
        <div className="flex items-baseline gap-2">
          <h2 id="results-title" className="text-lg font-semibold text-rock-900">
            {results.heading}
          </h2>
          <span className="text-sm text-rock-500">{fill(text.origin, { origin })}</span>
        </div>
        <span aria-live="polite" className="text-sm text-rock-500 tabular-nums">
          {count}
        </span>
      </div>

      <form
        method="get"
        action="/"
        aria-label={text.title}
        onSubmit={(event) => {
          event.preventDefault();
          apply(target);
        }}
        className="group flex flex-col gap-4 border-t border-rock-100 bg-rock-50/60 px-4 py-4"
      >
        <FilterRow id="filter-day" label={text.day}>
          {quickDays.map((date) => (
            <button
              key={date}
              type="button"
              aria-pressed={state.date === date}
              onClick={() => update({ date })}
              className={chipButton}
            >
              {dayLabel(date)}
            </button>
          ))}
          <select
            name="date"
            aria-label={text.day}
            value={state.date}
            onChange={(event) => update({ date: event.target.value })}
            className={select}
          >
            {dates.map((date) => (
              <option key={date} value={date}>
                {date === today || date === tomorrow
                  ? `${dayLabel(date)}, ${formatDay(date, messages.intlLocale)}`
                  : dayLabel(date)}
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
                id={`activity-${activity}`}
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
          label={text.travel}
          extra={
            <InfoButton id="travel-note" label={text.travelInfo}>
              {fill(text.travelNote, { origin })}
            </InfoButton>
          }
        >
          <div className="flex w-full max-w-sm flex-col gap-1">
            <span className="text-sm text-rock-800 tabular-nums">{travel(state.travelHours)}</span>
            <input
              type="range"
              name="travelMax"
              aria-label={text.travel}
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
          <div
            key={activity}
            className={
              activity === "snowshoeing"
                ? "hidden group-has-[#activity-snowshoeing:checked]:block"
                : "group-has-[#activity-snowshoeing:checked]:hidden"
            }
          >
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
                  {group.label}
                </label>
              ))}
            </FilterRow>
          </div>
        ))}

        <details open={advanced.length > 0 ? true : undefined} className="group/advanced border-t border-rock-100 pt-3">
          <summary className="flex min-h-6 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-rock-700 hover:text-rock-900 [&::-webkit-details-marker]:hidden">
            <svg
              aria-hidden="true"
              className="h-4 w-4 transition-transform group-open/advanced:rotate-180"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
            {text.advanced}
            {advanced.length > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-none font-bold text-white"
                >
                  {advanced.length}
                </span>
                <span className="sr-only">({fill(text.advancedCount, { count: advanced.length })})</span>
              </>
            )}
          </summary>

          <div className="mt-4 flex flex-col gap-4">
            <h3 className="text-xs font-semibold tracking-wide text-rock-500 uppercase">{text.sectionTour}</h3>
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
                format={metres}
                summary={rangeSummary(state.ascentM, ASCENT_BOUNDS, metres, text)}
              />
            </FilterRow>

            <FilterRow
              id="filter-duration"
              label={text.duration}
              extra={
                <InfoButton id="duration-note" label={text.durationInfo}>
                  <DurationNote text={text} />
                </InfoButton>
              }
            >
              <RangeField
                names={RANGE_PARAMS.hours}
                labels={{
                  min: fill(text.rangeFrom, { label: text.duration }),
                  max: fill(text.rangeTo, { label: text.duration }),
                }}
                bounds={HOURS_BOUNDS}
                value={state.hours}
                onChange={(value) => update({ hours: value })}
                format={hours}
                summary={rangeSummary(state.hours, HOURS_BOUNDS, hours, text)}
              />
            </FilterRow>

            <FilterRow
              id="filter-buffer"
              label={text.buffer}
              extra={
                <InfoButton id="buffer-note" label={text.bufferInfo}>
                  {text.bufferNote}
                </InfoButton>
              }
            >
              {BUFFER_CHOICES.map((choice) => (
                <label key={choice} className={chip}>
                  <input
                    type="radio"
                    name="buffer"
                    value={choice}
                    checked={state.bufferPercent === choice}
                    onChange={() => update({ bufferPercent: choice })}
                    aria-label={fill(text.percentUnit, { value: choice })}
                    className="sr-only"
                  />
                  {choice}
                </label>
              ))}
            </FilterRow>

            <label className="flex min-h-6 items-center gap-2 text-sm text-rock-700">
              <input
                type="checkbox"
                name="unknown"
                value="hide"
                checked={state.hideUnknown}
                onChange={(event) => update({ hideUnknown: event.target.checked })}
                className="size-4 accent-accent"
              />
              {text.hideUnknown}
            </label>

            <h3 className="mt-2 text-xs font-semibold tracking-wide text-rock-500 uppercase">{text.sectionTimes}</h3>
            <FilterRow id="filter-leave" label={text.leaveFrom}>
              <select
                name="leave"
                aria-label={text.leaveFrom}
                value={formatTime(state.leaveFrom)}
                onChange={(event) =>
                  update({
                    leaveFrom: LEAVE_CHOICES.find((m) => formatTime(m) === event.target.value) ?? DEFAULT_LEAVE_FROM,
                  })
                }
                className={select}
              >
                {LEAVE_CHOICES.map((minutes) => (
                  <option key={minutes} value={formatTime(minutes)}>
                    {formatTime(minutes)}
                  </option>
                ))}
              </select>
            </FilterRow>
            <FilterRow id="filter-home" label={text.homeBy}>
              <select
                name="home"
                aria-label={text.homeBy}
                value={state.homeBy === null ? "" : formatTime(state.homeBy)}
                onChange={(event) =>
                  update({ homeBy: HOME_CHOICES.find((m) => formatTime(m) === event.target.value) ?? null })
                }
                className={select}
              >
                <option value="">{text.lastConnection}</option>
                {HOME_CHOICES.slice(0, -1).map((minutes) => (
                  <option key={minutes} value={formatTime(minutes)}>
                    {clockTime(minutes)}
                  </option>
                ))}
              </select>
            </FilterRow>
          </div>
        </details>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rock-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {advanced.map((filter) => (
              <button
                key={filter.label}
                type="button"
                aria-label={fill(text.remove, { label: filter.label })}
                onClick={() => update(filter.clear)}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3 text-sm text-rock-800 hover:border-accent"
              >
                {filter.label}
                <span aria-hidden="true">✕</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setState({ ...fromSearch(parseTourSearch({ activity: state.activity }), tomorrow), date: state.date })
              }
              className="min-h-8 px-1 text-sm font-medium text-glacier-600 underline-offset-4 hover:underline"
            >
              {text.reset}
            </button>
            <noscript>
              <button type="submit" className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-white">
                {text.apply}
              </button>
            </noscript>
          </div>
          {withTravel && (
            <div role="radiogroup" aria-labelledby="sort-label" className="flex items-center gap-1.5">
              <span id="sort-label" className="text-[13px] font-semibold text-rock-700">
                {text.sort}
              </span>
              {(["travel", "name"] as const).map((sort) => (
                <label key={sort} className={chip}>
                  <input
                    type="radio"
                    name="sort"
                    value={sort}
                    checked={state.sort === sort}
                    onChange={() => update({ sort })}
                    className="sr-only"
                  />
                  {text.sorts[sort]}
                </label>
              ))}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}

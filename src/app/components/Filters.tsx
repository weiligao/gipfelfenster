"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import type { TourActivity } from "@/lib/catalogue/camptocamp";
import { formatNumber } from "@/lib/format";
import { gradeGroups } from "@/lib/grades";
import { fill, type Messages } from "@/lib/i18n";
import {
  ACTIVITIES,
  ASCENT_BOUNDS,
  BUFFER_CHOICES,
  DEFAULT_BUFFER_PERCENT,
  GRADE_PARAM,
  GRADE_SCALE,
  HOURS_BOUNDS,
  parseTourSearch,
  RANGE_PARAMS,
  tourSearchQuery,
  type RangeBounds,
  type TourSearch,
} from "@/lib/tour-search";
import { ExternalLink } from "./ExternalLink";
import { InfoButton } from "./InfoButton";
import { RangeField } from "./RangeField";
import { useApplySearch } from "./SearchShell";

/**
 * The filters, laid out like UtoTouren's: one row per filter, chips for choices. A
 * change updates the URL shortly after (the server renders the results); the state here
 * is the source while the page is open. Without JavaScript it is a plain GET form.
 */

interface State {
  activity: TourActivity;
  grades: Record<TourActivity, string[]>;
  hours: { min: number; max: number };
  ascentM: { min: number; max: number };
  bufferPercent: number;
  hideUnknown: boolean;
}

function fromSearch(search: TourSearch): State {
  const ends = (range: TourSearch["hours"], bounds: RangeBounds) => ({
    min: range.min ?? bounds.min,
    max: range.max ?? bounds.max,
  });
  return {
    activity: search.activity,
    grades: {
      skitouring: [],
      snowshoeing: [],
      [search.activity]: search.grades.map((grade) => grade.label),
    },
    hours: ends(search.hours, HOURS_BOUNDS),
    ascentM: ends(search.ascentM, ASCENT_BOUNDS),
    bufferPercent: search.bufferPercent,
    hideUnknown: search.hideUnknown,
  };
}

function toSearch(state: State): TourSearch {
  const open = (value: { min: number; max: number }, bounds: RangeBounds) => ({
    min: value.min > bounds.min ? value.min : null,
    max: value.max < bounds.max ? value.max : null,
  });
  const chosen = new Set(state.grades[state.activity]);
  return {
    activity: state.activity,
    grades: gradeGroups(GRADE_SCALE[state.activity]).filter((group) => chosen.has(group.label)),
    hours: open(state.hours, HOURS_BOUNDS),
    ascentM: open(state.ascentM, ASCENT_BOUNDS),
    bufferPercent: state.bufferPercent,
    hideUnknown: state.hideUnknown,
    page: 1,
  };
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

const chip =
  "inline-flex min-h-8 cursor-pointer items-center rounded-full border border-rock-200 bg-surface px-3 text-sm font-medium text-rock-700 hover:border-rock-300 has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600";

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
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function rangeSummary(
  value: { min: number; max: number },
  bounds: RangeBounds,
  format: (n: number) => string,
  text: Messages["filters"],
) {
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

/** Filters that differ from a fresh search: each grade, and each range, buffer or switch. */
function activeCount(state: State): number {
  return (
    state.grades[state.activity].length +
    Number(state.hours.min > HOURS_BOUNDS.min || state.hours.max < HOURS_BOUNDS.max) +
    Number(state.ascentM.min > ASCENT_BOUNDS.min || state.ascentM.max < ASCENT_BOUNDS.max) +
    Number(state.bufferPercent !== DEFAULT_BUFFER_PERCENT) +
    Number(state.hideUnknown)
  );
}

/**
 * The header of the results card, like UtoTouren's: the heading, a toggle for the
 * filter panel with the number of active filters, and how many tours match.
 */
export function Filters({
  search,
  counts,
  messages,
}: {
  search: TourSearch;
  /** Matching tours, and tours of the activity in the catalogue. */
  counts: { shown: number; total: number };
  messages: Messages;
}) {
  const text = messages.filters;
  const results = messages.results;
  const [open, setOpen] = useState(true);
  const panelId = useId();
  const apply = useApplySearch();
  const [state, setState] = useState(() => fromSearch(search));
  const current = tourSearchQuery({ ...search, page: 1 });
  const target = tourSearchQuery(toSearch(state));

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
    const follow = () => {
      const params = new URLSearchParams(window.location.search);
      const record = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
      setState(fromSearch(parseTourSearch(record)));
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);

  const update = (change: Partial<State>) => setState((previous) => ({ ...previous, ...change }));
  const number = (value: number) => formatNumber(value, messages.intlLocale);
  const hours = (value: number) => fill(text.hoursUnit, { value: number(value) });
  const metres = (value: number) => fill(text.metresUnit, { value: number(value) });

  const active = activeCount(state);
  const shownLong = fill(results.shownLong, counts);

  return (
    <div className="border-b border-rock-200">
      <div className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="results-title" className="text-lg font-semibold text-rock-900">
          {results.heading}
        </h2>
        <div className="flex items-center justify-between gap-4 sm:justify-end sm:gap-12">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
            className="flex min-h-6 cursor-pointer items-center gap-1.5 text-sm text-rock-500 hover:text-rock-700"
          >
            <svg
              aria-hidden="true"
              className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
            <span>{results.filterToggle}</span>
            {active > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-none font-bold text-white"
                >
                  {active}
                </span>
                <span className="sr-only">{fill(results.activeCount, { count: active })}</span>
              </>
            )}
          </button>
          <span aria-live="polite" title={shownLong} className="text-sm text-rock-500 tabular-nums">
            <span aria-hidden="true" className="sm:hidden">
              {fill(results.shownShort, counts)}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              {shownLong}
            </span>
            <span className="sr-only">{shownLong}</span>
          </span>
        </div>
      </div>

      <form
        id={panelId}
        hidden={!open}
        method="get"
        action="/"
        aria-label={text.title}
        onSubmit={(event) => {
          event.preventDefault();
          apply(target);
        }}
        className="group flex flex-col gap-4 border-t border-rock-100 bg-rock-50/60 px-4 py-4"
      >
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rock-100 pt-3">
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
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setState(fromSearch(parseTourSearch({ activity: state.activity })))}
              className="min-h-6 text-sm font-medium text-glacier-600 underline-offset-4 hover:underline"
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

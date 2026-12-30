"use client";

import { useRef, useState } from "react";
import { formatNumber } from "@/lib/format";
import { STOP_ENDS } from "@/lib/tours/ends";
import { CHECK_SOURCES, DATA_CHECKS } from "@/lib/tours/data-check";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { ORIGINS } from "@/lib/travel/origins";
import type { TravelStop } from "@/lib/travel/stop";
import type { TourActivity } from "@/lib/tours/tour";
import {
  ACTIVITIES,
  CLIMB_BOUNDS,
  DEFAULT_STOPS,
  ACTIVITY_SLUG,
  GRADED_ACTIVITIES,
  gradeBounds,
  isDefault,
  MIN_RATINGS,
  RANGE_PARAMS,
  TRAVEL_PARAM,
  TRAVEL_BOUNDS,
  tourSearchQuery,
  type GradedActivity,
  type TourSearch,
} from "@/lib/tour-search";
import { ActivityIcon } from "./ActivityIcon";
import { dayLabel } from "./day-label";
import { advancedChips, gradeLabels, mainChips, rangeSummary } from "./filters/chips";
import { FilterRow } from "./filters/FilterRow";
import { NoteTitle } from "./filters/NoteTitle";
import { SearchField } from "./filters/SearchField";
import { Switch } from "./filters/Switch";
import { RangeField } from "./RangeField";
import { Select } from "./Select";
import { StationField } from "./StationField";
import { useFilterState, type FilterState, type Span } from "./useFilterState";

/**
 * The results header and the filters, laid out like UtoTouren's: the heading, a "Filter"
 * button that collapses the panel, and the count. The four most used filters are always
 * in the panel (date, activity, travel time, grade); the rest sit behind "Erweiterte
 * Filter". The search by title or target stands below the panel, also while it is collapsed. A change updates the URL shortly after (the server renders the results);
 * without JavaScript it is a plain GET form.
 */

/** A chip's size: at least 32 px high on phones, for a thumb; from sm up as high as its text and padding, 26 px. */
const chipSize = "justify-center max-sm:min-h-8";
const chip = `${chipSize} inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rock-200 bg-surface px-2.5 py-1 text-xs font-medium text-rock-700 transition-colors hover:border-rock-300 hover:bg-rock-50 has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600`;
/**
 * The grade slider of the chosen activity only, also without JavaScript: the checked activity
 * radio shows its row. Written out in full so Tailwind finds the classes; the radios' ids use
 * the URL's names (`activity-ski-tour`), which have no underscore Tailwind would read as a
 * space.
 */
const GRADE_ROW_CLASS: Record<GradedActivity, string> = {
  skitouring: "hidden group-has-[#activity-ski-tour:checked]:block",
  snowshoeing: "hidden group-has-[#activity-snowshoe-tour:checked]:block",
  hiking: "hidden group-has-[#activity-hike:checked]:block",
  via_ferrata: "hidden group-has-[#activity-via-ferrata-tour:checked]:block",
  mountaineering: "hidden group-has-[#activity-high-alpine-tour:checked]:block",
  rock_climbing: "hidden group-has-[#activity-climbing:checked]:block",
  ice_climbing: "hidden group-has-[#activity-ice-climbing:checked]:block",
  mountain_biking: "hidden group-has-[#activity-mountain-bike-tour:checked]:block",
};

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

/** A chip group's choice after one of its chips was switched. */
function toggled<T>(chosen: readonly T[], value: T, on: boolean): T[] {
  return on ? [...chosen, value] : chosen.filter((other) => other !== value);
}

/** The slider over an activity's main grades. */
function GradeRange({
  activity,
  value,
  onChange,
  messages,
}: {
  activity: GradedActivity;
  value: Span;
  onChange: (value: Span) => void;
  messages: Messages;
}) {
  const text = messages.filters;
  const { grades, format } = gradeLabels(activity, messages.locale);
  const bounds = gradeBounds(activity);
  return (
    <RangeField
      names={RANGE_PARAMS.grade}
      labels={{ min: fill(text.rangeFrom, { label: text.grade }), max: fill(text.rangeTo, { label: text.grade }) }}
      bounds={bounds}
      value={value}
      onChange={onChange}
      format={format}
      summary={rangeSummary(value, bounds, format, text)}
      marks={grades}
    />
  );
}

/** What the data check opens, so the filters set by default hide none of the tours to check. */
const OPEN_DEFAULTS: Partial<FilterState> = {
  stops: [],
  withoutConnection: true,
  minWeather: "any",
  minConditions: "any",
};

export function Filters({
  search,
  origin,
  counts,
  others,
  messages,
  today,
  dates,
}: {
  search: TourSearch;
  /** The station travel starts from, with its name. */
  origin: TravelStop;
  /** Matching tours, and all tours of the activity. */
  counts: { shown: number; total: number };
  /** How many tours of other activities the search by name finds. */
  others: readonly { activity: TourActivity; count: number }[];
  messages: Messages;
  /** Today in Switzerland, YYYY-MM-DD. */
  today: string;
  /** The dates the date filter offers. */
  dates: readonly string[];
}) {
  const text = messages.filters;
  const results = messages.results;
  const { state, update, slide, reset, submit } = useFilterState(search, today);
  const [open, setOpen] = useState(true);
  // Erweiterte Filter start open when something in them is set.
  const [advancedOpen, setAdvancedOpen] = useState(
    () =>
      search.ascentM.min !== null ||
      search.ascentM.max !== null ||
      search.descentM.min !== null ||
      search.descentM.max !== null ||
      !isDefault(search.stops, DEFAULT_STOPS) ||
      search.withoutConnection ||
      search.withReports ||
      search.checks.length > 0 ||
      search.sources.length > 0,
  );
  const number = (value: number) => formatNumber(value, messages.intlLocale);
  const hours = (value: number) => fill(text.hoursUnit, { value: number(value) });
  const meters = (value: number) => fill(text.metersUnit, { value: number(value) });
  const travel = (value: number) => (value < TRAVEL_BOUNDS.max ? hours(value) : text.travelAny);

  const advanced = advancedChips(state, messages);
  const chips = [...mainChips(state, messages), ...advanced];
  const advancedButton = useRef<HTMLButtonElement>(null);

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
            {chips.length > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] leading-none font-bold text-white"
                >
                  {chips.length}
                </span>
                <span className="sr-only">({fill(text.activeCount, { count: chips.length })})</span>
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
        action={localePath(messages.locale, "/")}
        aria-label={text.title}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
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
              text={{
                label: text.stationLabel,
                clear: text.stationClear,
                none: text.stationNone,
                failed: text.stationFailed,
              }}
              onPick={(stop) => update({ from: stop.id === ORIGINS[0].id ? null : stop.id })}
            />
          </FilterRow>

          <FilterRow id="filter-date" label={text.date}>
            <Select
              name="date"
              aria-label={text.date}
              value={state.date}
              onChange={(event) => update({ date: event.target.value })}
            >
              {dates.map((date) => (
                <option key={date} value={date}>
                  {dayLabel(date, today, messages)}
                </option>
              ))}
            </Select>
          </FilterRow>

          <FilterRow id="filter-activity" label={text.activity}>
            {ACTIVITIES.map((activity) => (
              <label key={activity} className={chip}>
                <input
                  type="radio"
                  name="activity"
                  id={`activity-${ACTIVITY_SLUG[activity]}`}
                  value={ACTIVITY_SLUG[activity]}
                  checked={state.activity === activity}
                  onChange={() => update({ activity })}
                  className="sr-only"
                />
                {/* The negative margins keep the chip as high as the others. */}
                <ActivityIcon activity={activity} className="-my-0.5 size-4.5 max-sm:size-5" />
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
                name={TRAVEL_PARAM}
                aria-label={text.travelLimit}
                aria-valuetext={travel(state.travelHours)}
                min={TRAVEL_BOUNDS.min}
                max={TRAVEL_BOUNDS.max}
                step={TRAVEL_BOUNDS.step}
                value={state.travelHours}
                onChange={(event) => slide("travelHours", Number(event.target.value))}
                className="h-6 w-full cursor-pointer accent-accent"
              />
            </div>
          </FilterRow>

          {GRADED_ACTIVITIES.map((activity) => (
            <div key={activity} className={GRADE_ROW_CLASS[activity]}>
              <FilterRow id={`filter-grade-${activity}`} label={text.grade}>
                <GradeRange
                  activity={activity}
                  value={state.grades[activity]}
                  onChange={(value) => slide("grades", { ...state.grades, [activity]: value })}
                  messages={messages}
                />
              </FilterRow>
            </div>
          ))}

          <div className="border-t border-rock-100 pt-4">
            <button
              ref={advancedButton}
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
              <FilterRow id="filter-stops" label={text.stops}>
                {STOP_ENDS.map((ends) => (
                  <label key={ends} className={chip}>
                    <input
                      type="checkbox"
                      name="stops"
                      value={ends}
                      checked={state.stops.includes(ends)}
                      onChange={(event) => update({ stops: toggled(state.stops, ends, event.target.checked) })}
                      className="sr-only"
                    />
                    {text.stopEnds[ends]}
                  </label>
                ))}
              </FilterRow>
              <Switch checked={state.withoutConnection} onChange={(on) => update({ withoutConnection: on })}>
                {text.withoutConnection}
              </Switch>
              <Switch checked={state.withReports} onChange={(on) => update({ withReports: on })}>
                {text.withReports}
              </Switch>

              {(
                [
                  ["ascentM", "ascent"],
                  ["descentM", "descent"],
                ] as const
              ).map(([key, name]) => (
                <FilterRow key={key} id={`filter-${name}`} label={text[name]}>
                  <RangeField
                    names={RANGE_PARAMS[key]}
                    labels={{
                      min: fill(text.rangeFrom, { label: text[name] }),
                      max: fill(text.rangeTo, { label: text[name] }),
                    }}
                    bounds={CLIMB_BOUNDS}
                    value={state[key]}
                    onChange={(value) => slide(key, value)}
                    format={meters}
                    summary={rangeSummary(state[key], CLIMB_BOUNDS, meters, text)}
                  />
                </FilterRow>
              ))}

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

              <FilterRow id="filter-check" label={text.check}>
                {DATA_CHECKS.map((check) => (
                  <label key={check} className={chip}>
                    <input
                      type="checkbox"
                      name="check"
                      value={check}
                      checked={state.checks.includes(check)}
                      onChange={(event) =>
                        update({
                          ...(event.target.checked ? OPEN_DEFAULTS : {}),
                          checks: toggled(state.checks, check, event.target.checked),
                        })
                      }
                      className="sr-only"
                    />
                    {text.checks[check]}
                  </label>
                ))}
              </FilterRow>
              <FilterRow id="filter-source" label={text.source}>
                {CHECK_SOURCES.map((source) => (
                  <label key={source} className={chip}>
                    <input
                      type="checkbox"
                      name="source"
                      value={source}
                      checked={state.sources.includes(source)}
                      onChange={(event) =>
                        update({
                          ...(event.target.checked ? OPEN_DEFAULTS : {}),
                          sources: toggled(state.sources, source, event.target.checked),
                        })
                      }
                      className="sr-only"
                    />
                    {text.sources[source]}
                  </label>
                ))}
              </FilterRow>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-rock-100 pt-4">
              {chips.map((filter) => (
                <button
                  key={filter.label}
                  type="button"
                  aria-label={fill(text.remove, { label: filter.label })}
                  onClick={(event) => {
                    // This button goes, and with the last chip the row: the focus moves on to what stays.
                    const next = chips.length > 1 ? event.currentTarget.nextElementSibling : advancedButton.current;
                    (next as HTMLElement | null)?.focus();
                    update(filter.clear);
                  }}
                  className={`${chipSize} inline-flex cursor-pointer items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-medium text-rock-800 hover:border-accent`}
                >
                  {filter.label}
                  <span aria-hidden="true">✕</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  advancedButton.current?.focus();
                  reset();
                }}
                className="min-h-6 cursor-pointer px-1 text-sm font-medium text-glacier-600 underline-offset-4 hover:underline"
              >
                {text.reset}
              </button>
            </div>
          )}
          <noscript>
            <button type="submit" className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-white">
              {text.apply}
            </button>
          </noscript>
        </div>

        <div className="border-t border-rock-100 px-4 pt-3 pb-1">
          <SearchField value={state.text} onChange={(value) => slide("text", value)} text={text} />
          {others.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-rock-600">
              <span id="other-activities">{text.otherActivities}</span>
              <ul aria-labelledby="other-activities" className="flex flex-wrap gap-x-3">
                {others.map(({ activity, count }) => (
                  <li key={activity}>
                    {/* Through the filters' state, which would otherwise switch the activity back. */}
                    <a
                      href={localePath(
                        messages.locale,
                        `/${tourSearchQuery({ ...search, activity, grade: { min: null, max: null }, tour: null, page: 1 })}`,
                      )}
                      rel="nofollow"
                      onClick={(event) => {
                        event.preventDefault();
                        update({ activity });
                      }}
                      className="inline-flex min-h-8 items-center text-glacier-600 hover:underline"
                    >
                      {text.activities[activity]} ({number(count)})
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}

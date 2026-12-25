"use client";

import { useState } from "react";
import type { TourActivity } from "@/lib/tours/tour";
import { formatDay, formatNumber } from "@/lib/format";
import { gradeGroups } from "@/lib/grades";
import { CHECK_SOURCES, DATA_CHECKS } from "@/lib/tours/data-check";
import { TOUR_KINDS } from "@/lib/tours/kind";
import { fill, type Messages } from "@/lib/i18n";
import { ORIGINS } from "@/lib/travel/origins";
import type { TravelStop } from "@/lib/travel/stop";
import {
  ACTIVITIES,
  ASCENT_BOUNDS,
  DEFAULT_DAYS,
  DEFAULT_KINDS,
  ACTIVITY_SLUG,
  GRADE_PARAM,
  GRADE_SCALE,
  isDefault,
  MIN_RATINGS,
  nextDay,
  RANGE_PARAMS,
  TRAVEL_PARAM,
  ROUTE_TYPES,
  TRAVEL_BOUNDS,
  UNKNOWN_GRADE,
  type TourSearch,
} from "@/lib/tour-search";
import { advancedChips, rangeSummary } from "./filters/chips";
import { FilterRow } from "./filters/FilterRow";
import { NoteTitle } from "./filters/NoteTitle";
import { Switch } from "./filters/Switch";
import { RangeField } from "./RangeField";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { StationField } from "./StationField";
import { daysLabel } from "./tour-texts";
import { useFilterState, type FilterState } from "./useFilterState";

/**
 * The results header and the filters, laid out like UtoTouren's: the heading, a "Filter"
 * button that collapses the panel, and the count. The four most used filters are always
 * in the panel (date, activity, travel time, grade); the rest sit behind "Erweiterte
 * Filter". A change updates the URL shortly after (the server renders the results);
 * without JavaScript it is a plain GET form.
 */

/** A chip's size: at least 32 px high and wide on phones, for a thumb; from sm up as big as its text and padding, 26 px high. */
const chipSize = "justify-center max-sm:min-h-8 max-sm:min-w-8";
const chip = `${chipSize} inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rock-200 bg-surface px-2.5 py-1 text-xs font-medium text-rock-700 transition-colors hover:border-rock-300 hover:bg-rock-50 has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600`;
/**
 * The grade chips of the chosen activity only, also without JavaScript: the checked activity
 * radio shows its row. Written out in full so Tailwind finds the classes; the radios' ids use
 * the URL's names (`activity-ski-tour`), which have no underscore Tailwind would read as a
 * space.
 */
const GRADE_ROW_CLASS: Record<TourActivity, string> = {
  skitouring: "hidden group-has-[#activity-ski-tour:checked]:block",
  snowshoeing: "hidden group-has-[#activity-snowshoe-tour:checked]:block",
  hiking: "hidden group-has-[#activity-hike:checked]:block",
  via_ferrata: "hidden group-has-[#activity-via-ferrata-tour:checked]:block",
  mountaineering: "hidden group-has-[#activity-high-alpine-tour:checked]:block",
  rock_climbing: "hidden group-has-[#activity-climbing:checked]:block",
  ice_climbing: "hidden group-has-[#activity-ice-climbing:checked]:block",
  mountain_biking: "hidden group-has-[#activity-mountain-bike-tour:checked]:block",
};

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

/** A chip group's choice after one of its chips was switched. */
function toggled<T>(chosen: readonly T[], value: T, on: boolean): T[] {
  return on ? [...chosen, value] : chosen.filter((other) => other !== value);
}

/** What the data check opens, so the filters set by default hide none of the tours to check. */
const OPEN_DEFAULTS: Partial<FilterState> = { kinds: [], days: [], minWeather: "any", minConditions: "any" };

export function Filters({
  search,
  origin,
  counts,
  dayChoices,
  messages,
  today,
  dates,
}: {
  search: TourSearch;
  /** The station travel starts from, with its name. */
  origin: TravelStop;
  /** Matching tours, and all tours of the activity. */
  counts: { shown: number; total: number };
  /** The numbers of days the activity's tours take. */
  dayChoices: readonly number[];
  messages: Messages;
  /** Today in Switzerland, YYYY-MM-DD. */
  today: string;
  /** The dates the date filter offers. */
  dates: readonly string[];
}) {
  const text = messages.filters;
  const results = messages.results;
  const tomorrow = nextDay(today);
  const { state, update, slide, reset, submit } = useFilterState(search, today);
  const [open, setOpen] = useState(true);
  // Erweiterte Filter start open when something in them is set.
  const [advancedOpen, setAdvancedOpen] = useState(
    () =>
      search.routeTypes.length > 0 ||
      search.ascentM.min !== null ||
      search.ascentM.max !== null ||
      !isDefault(search.kinds, DEFAULT_KINDS) ||
      !isDefault(search.days, DEFAULT_DAYS) ||
      search.withReports ||
      search.checks.length > 0 ||
      search.sources.length > 0,
  );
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

  const advanced = advancedChips(state, messages);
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
                  id={`activity-${ACTIVITY_SLUG[activity]}`}
                  value={ACTIVITY_SLUG[activity]}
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

          {ACTIVITIES.map((activity) => (
            <div key={activity} className={GRADE_ROW_CLASS[activity]}>
              <FilterRow id={`filter-grade-${activity}`} label={text.grade}>
                {[
                  ...gradeGroups(GRADE_SCALE[activity]).map(({ label }) => ({ value: label, label })),
                  { value: UNKNOWN_GRADE, label: text.unknownGrade },
                ].map(({ value, label }) => (
                  <label key={value} className={chip}>
                    <input
                      type="checkbox"
                      name={GRADE_PARAM}
                      value={value}
                      checked={state.grades[activity].includes(value)}
                      onChange={(event) =>
                        update({
                          grades: {
                            ...state.grades,
                            [activity]: toggled(state.grades[activity], value, event.target.checked),
                          },
                        })
                      }
                      className="sr-only"
                    />
                    {label}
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
              <FilterRow id="filter-kind" label={text.kind}>
                {TOUR_KINDS.map((kind) => (
                  <label key={kind} className={chip}>
                    <input
                      type="checkbox"
                      name="kind"
                      value={kind}
                      checked={state.kinds.includes(kind)}
                      onChange={(event) => update({ kinds: toggled(state.kinds, kind, event.target.checked) })}
                      className="sr-only"
                    />
                    {messages.tour.kinds[kind]}
                  </label>
                ))}
              </FilterRow>
              <FilterRow id="filter-days" label={text.days}>
                {/* A chosen number stays, also when no tour of this activity takes so many days. */}
                {[...new Set([...DEFAULT_DAYS, ...dayChoices, ...state.days])]
                  .sort((a, b) => a - b)
                  .map((count) => (
                    <label key={count} className={chip}>
                      <input
                        type="checkbox"
                        name="days"
                        value={count}
                        checked={state.days.includes(count)}
                        onChange={(event) => update({ days: toggled(state.days, count, event.target.checked) })}
                        className="sr-only"
                      />
                      {daysLabel([count], messages)}
                    </label>
                  ))}
              </FilterRow>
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
                        update({ routeTypes: toggled(state.routeTypes, type, event.target.checked) })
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
                  onChange={(value) => slide("ascentM", value)}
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

          <div className="flex flex-wrap items-center gap-1.5 border-t border-rock-100 pt-4">
            {advanced.map((filter) => (
              <button
                key={filter.label}
                type="button"
                aria-label={fill(text.remove, { label: filter.label })}
                onClick={() => update(filter.clear)}
                className={`${chipSize} inline-flex cursor-pointer items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-medium text-rock-800 hover:border-accent`}
              >
                {filter.label}
                <span aria-hidden="true">✕</span>
              </button>
            ))}
            <button
              type="button"
              onClick={reset}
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

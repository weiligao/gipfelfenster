"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { formatHoursMinutes, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { PAGE_SIZE, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { sbbLink } from "@/lib/travel/sbb-link";
import { clockTime, type TravelStop } from "@/lib/travel/stop";
import { ExpandableRow } from "./ExpandableRow";
import { ExternalLink } from "./ExternalLink";
import { RecentReports } from "./RecentReports";
import { RouteTypeIcon } from "./RouteTypeIcon";
import { Tooltip } from "./Tooltip";
import { MoreRoutes, SimilarTours } from "./TourLinks";
import { endNotes } from "./tour-texts";
import { TourTitle } from "./TourTitle";
import { SortBar, SortHeader } from "./TourSort";
import { RatingValue, WaypointTable } from "./WeatherDetails";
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
const widerKeys = new Set(["descent", "highest"]);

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

function meters(value: Sourced<number> | null, messages: Messages) {
  return value ? formatMeters(value.value, messages.intlLocale) : null;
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

interface Journey {
  label: string;
  from: TravelStop;
  to: TravelStop;
  leg: { departure: number; arrival: number; via?: TravelStop };
  others: string;
}

/**
 * The two journeys the travel time adds up: each with its length and whether there are slower
 * ones arriving earlier or leaving later in the title, departure and arrival on two lines, the
 * hub of a journey joined there, and a link that opens the connection in SBB's timetable.
 */
function Journeys({ journeys, date, messages }: { journeys: Journey[]; date: string; messages: Messages }) {
  const text = messages.tour;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <div className="grid max-w-xl gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-1">
      {journeys.map(({ label, from, to, leg, others }) => (
        <div key={label}>
          <p className="font-medium text-rock-500">
            {fill(text.journeyTitle, { label, duration: formatHoursMinutes(leg.arrival - leg.departure), others })}
          </p>
          <ol className="mt-0.5 ml-1 border-l-2 border-rock-200 pl-2 text-rock-800 tabular-nums">
            {[
              { key: "departure", minutes: leg.departure, stop: from },
              { key: "arrival", minutes: leg.arrival, stop: to },
            ].map(({ key, minutes, stop }) => (
              <li key={key} className="flex items-baseline gap-2">
                <span className="w-10 shrink-0">{clockTime(minutes)}</span>
                <span>{stop.name}</span>
              </li>
            ))}
          </ol>
          {leg.via && <p className="mt-1 text-rock-600">{fill(text.via, { hub: leg.via.name })}</p>}
          <ExternalLink
            href={sbbLink(from, to, date, leg.departure, language)}
            label={fill(text.onSbbLabel, { label })}
            messages={messages}
            className="inline-block py-1 text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            {text.onSbb}
          </ExternalLink>
        </div>
      ))}
    </div>
  );
}

/** A part of the details sheet: its heading in a label column from sm up, above it on phones. */
function Section({ heading, children, className = "" }: { heading: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <h3 className="mb-2 font-semibold text-rock-700">{heading}</h3>
      {children}
    </section>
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
  const noSourceValue = fill(text.noSourceValue, { source: tour.site });
  const typeName = text.routeTypes[tour.routeType];
  const travel = tour.travel;
  // [key, label, value or null when its source doesn't give it]: columns from sm up, the details below sm.
  const values: [string, string, ReactNode][] = [
    ["grade", text.grade, tour.grade?.value.label ?? null],
    ["ascent", text.ascent, meters(tour.ascentM, messages)],
    ["descent", text.descent, meters(tour.descentM, messages)],
    ["highest", text.highestPoint, meters(tour.highestPointM, messages)],
  ];
  const others = (count: number, none: string, some: string) => (count === 0 ? none : fill(some, { count }));
  const journeys: Journey[] = [];
  if (travel?.startStop && travel.out) {
    journeys.push({
      label: text.outbound,
      from: origin,
      to: travel.startStop,
      leg: travel.out,
      others: others(travel.earlierOut, text.earliest, text.earlier),
    });
  }
  if (travel?.endStop && travel.back) {
    journeys.push({
      label: text.return,
      from: travel.endStop,
      to: origin,
      leg: travel.back,
      others: others(travel.laterBack, text.latest, text.later),
    });
  }
  const ends = endNotes(tour, messages);
  // Without a stop near any of its ends, the notes on them say why there is no travel time.
  const noTravel = tour.hasStop ? text.noConnection : ends.join(", ");
  const travelTime = travel ? formatHoursMinutes(travel.minutes) : null;
  const weather = tour.weather;
  // Why a rating is missing: no forecast for the day, none at the tour's points, or no snow depth.
  let missing = text.noForecastDay;
  if (withWeather) {
    missing = text.noForecastTour;
  }
  const conditions = weather?.value.conditions ?? null;
  let conditionsMissing = missing;
  if (weather) {
    conditionsMissing = text.noSnowDepth;
  }
  const ratings = [
    {
      key: "weather",
      label: text.weather,
      rated: weather?.value.weather ?? null,
      missing,
    },
    {
      key: "conditions",
      label: text.conditions,
      rated: conditions,
      missing: conditionsMissing,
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
            {/* One line high and centered in it, level with the row's text. */}
            <span className="flex h-lh items-center">
              <RouteTypeIcon type={tour.routeType} label={typeName} />
            </span>
          </td>
          <td className={td}>
            <TourTitle tour={tour} messages={messages} />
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
        <div
          className={`grid gap-y-6 text-xs sm:gap-y-4 ${(withTravel || ends.length > 0) && weather ? "xl:grid-cols-[auto_16rem] xl:justify-center xl:gap-x-16" : ""}`}
        >
          {/* From xl up waypoints and travel sit side by side with the reports below the waypoints; below xl waypoints, travel and reports follow each other. The values are for narrow screens only. */}
          {/* The values that aren't columns: all of them on phones, descent and highest point below 900 px. */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 min-[900px]:hidden">
            <div className="sm:hidden">
              <dt className="font-medium text-rock-500">{text.routeType}</dt>
              <dd className="flex items-center gap-1 text-rock-800">
                <RouteTypeIcon type={tour.routeType} />
                {typeName}
              </dd>
            </div>
            {values.map(([key, label, value]) => (
              <div
                key={label}
                className={`${value === null ? "col-span-2" : ""} ${widerKeys.has(key) ? "" : "sm:hidden"}`}
              >
                <dt className="font-medium text-rock-500">{label}</dt>
                <dd className="text-rock-800 tabular-nums">{value ?? noSourceValue}</dd>
              </div>
            ))}
            {withTravel && (
              <div className={`${travelTime === null ? "col-span-2" : ""} sm:hidden`}>
                <dt className="font-medium text-rock-500">{text.travel}</dt>
                <dd className="text-rock-800 tabular-nums">{travelTime ?? noTravel}</dd>
              </div>
            )}
            {/* From sm up the row's rating cells show the ratings, and their notes the reasons. */}
            {ratings.map(({ key, label, rated, missing: reason }) => (
              <div key={key} className="sm:hidden">
                <dt className="font-medium text-rock-500">{label}</dt>
                <dd className="text-rock-800">
                  <RatingValue rated={rated} missing={reason} messages={messages} />
                </dd>
              </div>
            ))}
          </dl>
          {weather && (
            <Section heading={text.sections.waypoints}>
              <WaypointTable weather={weather} profile={ACTIVITY_PROFILES[tour.activity]} messages={messages} />
            </Section>
          )}
          {(withTravel || ends.length > 0) && (
            <Section heading={text.sections.travel}>
              {travel && <Journeys journeys={journeys} date={date} messages={messages} />}
              {withTravel && !travel && tour.hasStop && <p className="text-rock-700">{text.noConnection}</p>}
              {ends.map((note) => (
                <p key={note} className="mt-1 text-rock-700">
                  {note}
                </p>
              ))}
            </Section>
          )}
          {tour.reports && (
            <Section heading={text.sections.reports}>
              <RecentReports reports={tour.reports} messages={messages} />
            </Section>
          )}
          {tour.moreRoutes.length > 0 && (
            <Section heading={text.sections.moreRoutes}>
              <MoreRoutes tour={tour} search={search} messages={messages} />
            </Section>
          )}
          {tour.similar.length > 0 && (
            <Section heading={text.sections.similar}>
              <SimilarTours tour={tour} messages={messages} />
            </Section>
          )}
        </div>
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
  const [more, setMore] = useState<TourSummary[]>([]);
  const [page, setPage] = useState(results.page);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  // What the status line tells screen readers after "Mehr anzeigen", and the tour to focus.
  const [announcement, setAnnouncement] = useState("");
  // A new object per load, so the effect below runs even when it names the same tour again.
  const [focusTour, setFocusTour] = useState<{ id: number } | null>(null);
  const tbody = useRef<HTMLTableSectionElement>(null);
  const tours = [...results.tours, ...more];
  const shown = (results.page - 1) * PAGE_SIZE + tours.length;

  // Focus moves to a tour's title, the first link of the row before its details row: the
  // first added, or the last listed when the last page added none. It would otherwise stay
  // on "Mehr anzeigen", above the new rows, or be lost when the last page removes it.
  useEffect(() => {
    if (focusTour !== null) {
      tbody.current
        ?.querySelector(`[id="tour-details-${focusTour.id}"]`)
        ?.previousElementSibling?.querySelector("a")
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

import Link from "next/link";
import type { ReactNode } from "react";
import type { RouteType } from "@/lib/catalogue/camptocamp";
import type { TourResults, TourSummary } from "@/lib/catalogue/tour-summary";
import { formatDuration, formatHoursMinutes, formatMetres } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { MAX_PAGE, nextDay, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { clockTime, sbbLink, type LinkStop } from "@/lib/travel/sbb-link";
import { travelMinutes } from "@/lib/travel/timeline";
import type { TourDay } from "@/lib/travel/tour-day";
import { ExpandableRow } from "./ExpandableRow";
import { InfoButton } from "./InfoButton";
import { WarningIcon } from "./WarningIcon";

/**
 * The fitting tours as a table, its columns grouped by the question they answer: the tour,
 * how demanding it is ("Anspruch") and how the day works out ("Dein Tag"). Below lg only
 * the title, the grade and the time home show; every row's chevron opens the timeline,
 * the SBB links and the rest. "Mehr anzeigen" loads the next PAGE_SIZE tours (a link, so
 * it also works without JavaScript).
 */

const thBase = "whitespace-nowrap px-3 py-2 text-xs font-semibold text-rock-500";
const th = `${thBase} text-left`;
const thNumeric = `${thBase} text-right`;
const td = "px-3 py-3 align-top text-sm text-rock-700";
const wide = "hidden lg:table-cell";
/** Number columns are right-aligned, so the digits line up. */
const numeric = "whitespace-nowrap text-right tabular-nums";

/** A missing value, shown as a dash like UtoTouren's and read as "unknown". */
function Unknown({ messages }: { messages: Messages }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{messages.common.unknown}</span>
    </>
  );
}

function metres(value: Sourced<number> | null, messages: Messages) {
  return value ? formatMetres(value.value, messages.intlLocale) : <Unknown messages={messages} />;
}

/** Round trip: a loop back to the start. Traverse: from one point to another. */
const ROUTE_TYPE_PATHS: Record<RouteType, string> = {
  "round-trip": "M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4",
  traverse: "M3 12h16m-5-5 5 5-5 5",
};

/** The route type as an icon; its name shows as a tooltip and is read by screen readers. */
function RouteTypeIcon({ type, messages }: { type: RouteType; messages: Messages }) {
  const name = messages.tour.routeTypes[type];
  return (
    <svg
      role="img"
      aria-label={name}
      className="inline h-4 w-4 shrink-0 text-rock-500"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <title>{name}</title>
      <path d={ROUTE_TYPE_PATHS[type]} />
    </svg>
  );
}

function TourTitle({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  return (
    <a
      href={tour.url}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-glacier-600 hover:underline"
    >
      {tour.title}
      <span className="sr-only">
        {" "}
        {messages.tour.onCamptocamp} {messages.common.opensInNewTab}
      </span>
      <svg
        aria-hidden="true"
        className="mb-0.5 ml-1 inline h-3 w-3 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
        />
      </svg>
    </a>
  );
}

/** Where the day starts and ends: the chosen stops, or else the nearest stop. */
function stopsLine(tour: TourSummary): string {
  if (tour.day) {
    const { startStop, endStop } = tour.day;
    return startStop.id === endStop.id ? startStop.name : `${startStop.name} → ${endStop.name}`;
  }
  return tour.stops[0]?.name ?? "";
}

/** A link to the SBB timetable; trips after midnight are on the next day's timetable. */
function SbbButton({ href, label, messages }: { href: string; label: string; messages: Messages }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-8 items-center rounded-md border border-rock-300 bg-surface px-3 text-sm font-medium text-rock-700 hover:bg-rock-100"
    >
      {label}
      <span className="sr-only"> {messages.common.opensInNewTab}</span>
    </a>
  );
}

function tripLink(from: LinkStop, to: LinkStop, date: string, minutes: number): string {
  return minutes >= 1440 ? sbbLink(from, to, nextDay(date), minutes) : sbbLink(from, to, date, minutes);
}

function Timeline({
  day,
  origin,
  date,
  homeBy,
  messages,
}: {
  day: TourDay;
  origin: LinkStop;
  date: string;
  homeBy: number | null;
  messages: Messages;
}) {
  const text = messages.tour;
  const home = day.home;
  let later = "";
  if (home) {
    if (home.laterOptions === 0) {
      later = text.noLater;
    } else if (homeBy === null) {
      later = fill(text.laterToday, { count: home.laterOptions });
    } else {
      later = fill(text.later, { count: home.laterOptions, time: clockTime(homeBy) });
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <ol aria-label={text.timeline} className="flex flex-col gap-1 text-sm text-rock-800">
        <li>
          {fill(text.leave, { stop: origin.name, time: clockTime(day.outbound.departure) })} →{" "}
          {fill(text.arrive, { stop: day.startStop.name, time: clockTime(day.outbound.arrival) })}
        </li>
        {home ? (
          <>
            <li>
              {fill(text.start, { time: clockTime(day.start) })} · {fill(text.summit, { time: clockTime(day.summit) })}{" "}
              · {fill(text.back, { time: clockTime(day.back) })}
            </li>
            <li className="flex flex-wrap items-center gap-x-1.5">
              <span>
                {fill(text.returnTrip, { stop: day.endStop.name, time: clockTime(home.journey.departure) })} →{" "}
                {fill(text.arrive, { stop: origin.name, time: clockTime(home.journey.arrival) })}
              </span>
              <span className="inline-flex items-center gap-1 text-rock-500">
                {home.laterOptions === 0 && <WarningIcon className="h-4 w-4" />}({later})
              </span>
            </li>
          </>
        ) : (
          <li>
            {fill(text.start, { time: clockTime(day.start) })} · {text.durationUnknown}
          </li>
        )}
      </ol>
      <div className="flex flex-wrap gap-2">
        <SbbButton
          href={tripLink(origin, day.startStop, date, day.outbound.departure)}
          label={text.sbbOut}
          messages={messages}
        />
        {home && (
          <SbbButton
            href={tripLink(day.endStop, origin, date, home.journey.departure)}
            label={text.sbbBack}
            messages={messages}
          />
        )}
      </div>
    </div>
  );
}

function Row({ tour, context, messages }: { tour: TourSummary; context: TableContext; messages: Messages }) {
  const text = messages.tour;
  const { withTravel } = context;
  const grade = tour.grade?.value.label ?? <Unknown messages={messages} />;
  const duration = tour.duration ? (
    formatDuration(tour.duration.value, messages.intlLocale)
  ) : (
    <Unknown messages={messages} />
  );
  const day = tour.day;
  const travel = day ? travelMinutes(day) : null;
  const underway = day ? (
    <>
      {clockTime(day.outbound.departure)}–
      {day.home ? clockTime(day.home.journey.arrival) : <Unknown messages={messages} />}
    </>
  ) : (
    <Unknown messages={messages} />
  );
  const travelTime = travel === null ? <Unknown messages={messages} /> : formatHoursMinutes(travel);

  // Columns from lg up: [label, value, alignment]. Below lg they move into the details.
  const effort: [string, ReactNode, string][] = [
    [text.grade, grade, "whitespace-nowrap"],
    [text.ascent, metres(tour.ascentM, messages), numeric],
    [text.duration, duration, numeric],
  ];
  const dayColumns: [string, ReactNode, string][] = withTravel
    ? [
        [text.underway, underway, numeric],
        [text.travel, travelTime, numeric],
      ]
    : [];
  const more: [string, ReactNode][] = [
    [text.descent, metres(tour.descentM, messages)],
    [text.highestPoint, metres(tour.highestPointM, messages)],
    [text.routeType, text.routeTypes[tour.routeType]],
    [text.stops, tour.stops.map((stop) => stop.name).join(", ") || <Unknown messages={messages} />],
  ];
  return (
    <ExpandableRow
      id={String(tour.id)}
      colSpan={context.columns}
      labels={{
        expand: fill(text.expand, { title: tour.title }),
        collapse: fill(text.collapse, { title: tour.title }),
      }}
      cells={
        <>
          <td className={td}>
            <TourTitle tour={tour} messages={messages} />
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-rock-500">
              <RouteTypeIcon type={tour.routeType} messages={messages} />
              <span>{stopsLine(tour)}</span>
            </div>
          </td>
          {[...effort, ...dayColumns].map(([term, value, align]) => (
            <td key={term} className={`${td} ${wide} ${align}`}>
              {value}
            </td>
          ))}
          <td className={`${td} text-right whitespace-nowrap lg:hidden`}>
            <div className="font-medium text-rock-800">{grade}</div>
            {day?.home && (
              <div className="text-xs text-rock-500 tabular-nums">
                {fill(text.homeAt, { time: clockTime(day.home.journey.arrival) })}
              </div>
            )}
          </td>
        </>
      }
      details={
        <div className="flex flex-col gap-4">
          {day && (
            <Timeline
              day={day}
              origin={context.origin}
              date={context.date}
              homeBy={context.homeBy}
              messages={messages}
            />
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
            {[...effort, ...dayColumns].map(([term, value]) => (
              <div key={term} className="lg:hidden">
                <dt className="font-medium text-rock-500">{term}</dt>
                <dd className="text-rock-800 tabular-nums">{value}</dd>
              </div>
            ))}
            {more.map(([term, value]) => (
              <div key={term}>
                <dt className="font-medium text-rock-500">{term}</dt>
                <dd className="text-rock-800">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      }
    />
  );
}

interface TableContext {
  withTravel: boolean;
  origin: LinkStop;
  /** The day searched, YYYY-MM-DD. */
  date: string;
  homeBy: number | null;
  /** All columns, for the details row. */
  columns: number;
}

export function TourTable({
  results,
  search,
  messages,
  origin,
  date,
  withTravel,
}: {
  results: TourResults;
  search: TourSearch;
  messages: Messages;
  origin: LinkStop;
  date: string;
  withTravel: boolean;
}) {
  const text = messages.results;
  const columns = messages.tour;
  const shown = results.tours.length;
  // Title, three effort columns, two for the day, the phone summary and the chevron.
  const context: TableContext = {
    withTravel,
    origin,
    date,
    homeBy: search.homeBy,
    columns: withTravel ? 8 : 6,
  };
  return (
    <>
      {results.tours.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-rock-600">{text.none}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <caption className="sr-only">
              {withTravel
                ? fill(text.fitting, { shown: results.total })
                : fill(text.shownLong, { shown: results.total, total: results.available })}
            </caption>
            <thead className="hidden border-b border-rock-200 bg-rock-50 lg:table-header-group">
              <tr>
                <th scope="col" rowSpan={2} className={`${th} align-bottom`}>
                  {columns.title}
                </th>
                <th scope="colgroup" colSpan={3} className={`${th} border-b border-rock-200`}>
                  {columns.effort}
                </th>
                {withTravel && (
                  <th scope="colgroup" colSpan={2} className={`${th} border-b border-rock-200`}>
                    <span className="inline-flex items-center gap-1.5">
                      {columns.day}
                      <InfoButton id="day-note" label={columns.dayInfo}>
                        {columns.dayNote}
                      </InfoButton>
                    </span>
                  </th>
                )}
                <td rowSpan={2} />
              </tr>
              <tr>
                <th scope="col" className={th}>
                  {columns.grade}
                </th>
                {[columns.ascent, columns.duration, ...(withTravel ? [columns.underway, columns.travel] : [])].map(
                  (label) => (
                    <th key={label} scope="col" className={thNumeric}>
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {results.tours.map((tour) => (
                <Row key={tour.id} tour={tour} context={context} messages={messages} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {shown < results.total && (
        <div className="border-t border-rock-200 bg-rock-50 px-4 py-4 text-center">
          {results.page < MAX_PAGE ? (
            // A link to the same search with one more page: the server renders the longer
            // list, and it works without JavaScript. The visible text is the accessible name.
            <Link
              href={`/${tourSearchQuery({ ...search, page: results.page + 1 })}`}
              scroll={false}
              className="inline-flex w-full items-center justify-center rounded-md border border-rock-300 bg-surface px-6 py-3 text-sm font-medium text-rock-700 hover:bg-rock-100 sm:w-auto sm:py-2"
            >
              {text.showMore}
            </Link>
          ) : (
            <p className="text-sm text-rock-600">{fill(text.refine, { shown, total: results.total })}</p>
          )}
        </div>
      )}
    </>
  );
}

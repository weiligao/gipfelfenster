import Link from "next/link";
import type { TourResults, TourSummary } from "@/lib/catalogue/tour-summary";
import type { ReactNode } from "react";
import type { RouteType } from "@/lib/catalogue/camptocamp";
import { formatDate, formatDuration, formatMetres } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { PAGE_SIZE, tourSearchQuery, type TourSearch } from "@/lib/tour-search";

/**
 * The matching tours as a table, like UtoTouren's: every column from lg up; below that
 * the title, grade and duration, with the other values in a "Details" disclosure
 * (a native <details>, so it works without JavaScript).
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

function stops(tour: TourSummary) {
  return tour.stops.map((stop) => stop.name).join(", ");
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
      className="inline h-5 w-5 text-rock-600"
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

function Row({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  const text = messages.tour;
  // [label, value, alignment of its table cell]
  const details: [string, ReactNode, string][] = [
    [text.ascent, metres(tour.ascentM, messages), numeric],
    [text.descent, metres(tour.descentM, messages), numeric],
    [text.highestPoint, metres(tour.highestPointM, messages), numeric],
    [text.routeType, <RouteTypeIcon key="type" type={tour.routeType} messages={messages} />, "whitespace-nowrap"],
    [text.stops, stops(tour) || <Unknown messages={messages} />, ""],
  ];
  return (
    <tr className="border-b border-rock-100 hover:bg-rock-50">
      <td className={td}>
        <TourTitle tour={tour} messages={messages} />
        <details className="mt-1 lg:hidden">
          <summary className="inline-flex min-h-6 cursor-pointer items-center text-xs font-medium text-rock-500">
            {text.details}
            <span className="sr-only"> {fill(text.detailsFor, { title: tour.title })}</span>
          </summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            {details.map(([term, value]) => (
              <div key={term} className="contents">
                <dt className="font-medium text-rock-500">{term}</dt>
                <dd className="text-rock-800">{term === text.routeType ? text.routeTypes[tour.routeType] : value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </td>
      <td className={`${td} whitespace-nowrap`}>{tour.grade?.value.label ?? <Unknown messages={messages} />}</td>
      <td className={`${td} ${numeric}`}>
        {tour.duration ? formatDuration(tour.duration.value, messages.intlLocale) : <Unknown messages={messages} />}
      </td>
      {details.map(([term, value, align]) => (
        <td key={term} className={`${td} ${wide} ${align}`}>
          {value}
        </td>
      ))}
    </tr>
  );
}

export function TourTable({
  results,
  search,
  messages,
}: {
  results: TourResults;
  search: TourSearch;
  messages: Messages;
}) {
  const text = messages.results;
  const columns = messages.tour;
  const pages = Math.max(1, Math.ceil(results.total / PAGE_SIZE));
  const pageLink = (page: number) => `/${tourSearchQuery({ ...search, page })}`;
  const link = "min-h-6 font-medium text-glacier-600 underline-offset-4 hover:underline";
  return (
    <section aria-labelledby="results-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="results-title" className="text-lg font-semibold text-rock-900">
          {results.total === 1 ? text.countOne : fill(text.countMany, { count: results.total })}
        </h2>
        <p className="text-sm text-rock-500">
          {results.catalogueAsOf
            ? fill(text.catalogueAsOf, { date: formatDate(results.catalogueAsOf, messages.intlLocale) })
            : text.catalogueMissing}
        </p>
      </div>

      {results.tours.length === 0 ? (
        <p className="rounded-lg border border-rock-200 bg-surface p-4 text-sm text-rock-700">{text.none}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-rock-200 bg-surface">
          <table className="w-full border-collapse">
            <caption className="sr-only">
              {results.total === 1 ? text.countOne : fill(text.countMany, { count: results.total })}
            </caption>
            <thead className="border-b border-rock-200 bg-rock-50">
              <tr>
                <th scope="col" className={th}>
                  {columns.title}
                </th>
                <th scope="col" className={th}>
                  {columns.grade}
                </th>
                <th scope="col" className={thNumeric}>
                  {columns.duration}
                </th>
                {[columns.ascent, columns.descent, columns.highestPoint].map((label) => (
                  <th key={label} scope="col" className={`${thNumeric} ${wide}`}>
                    {label}
                  </th>
                ))}
                {[columns.routeType, columns.stops].map((label) => (
                  <th key={label} scope="col" className={`${th} ${wide}`}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.tours.map((tour) => (
                <Row key={tour.id} tour={tour} messages={messages} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label={text.pages} className="flex flex-wrap items-center gap-4 text-sm">
          {results.page > 1 && (
            <Link href={pageLink(results.page - 1)} rel="prev" className={link}>
              {text.previous}
            </Link>
          )}
          <span className="text-rock-600">{fill(text.page, { page: results.page, pages })}</span>
          {results.page < pages && (
            <Link href={pageLink(results.page + 1)} rel="next" className={link}>
              {text.next}
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}

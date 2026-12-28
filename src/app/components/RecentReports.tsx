"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { ShownReport } from "@/lib/reports/recent";
import { ExternalLink } from "./ExternalLink";
import { useJson } from "./useJson";

const cell = "py-2 pr-4 align-top";
const wide = "hidden sm:table-cell";

/**
 * A tour's last reports, and all of them when one asks, as a table: the date, linked to the report on Camptocamp, the
 * reported difficulty, the reporter's rating of the conditions and the snow line. The rating is a word under a heading
 * of its own, without the icon of Gipfelfenster's ratings, so the two aren't mixed up. Outings are CC BY-NC-ND, so
 * nothing is derived from them: no summary, no score.
 */
export function RecentReports({
  tourId,
  reports: last,
  hasMore,
  messages,
}: {
  tourId: number;
  reports: readonly ShownReport[];
  /** Whether the tour has more than these. */
  hasMore: boolean;
  messages: Messages;
}) {
  const text = messages.tour.reports;
  const [isAsked, setAsked] = useState(false);
  const answer = useJson<ShownReport[]>(isAsked ? `/api/tours/${tourId}/reports` : null);
  const all = answer?.data;
  const list = useRef<HTMLTableSectionElement>(null);
  useEffect(() => {
    if (all) {
      // The button that had the focus is gone: on to the first report it added.
      list.current?.children[last.length]?.querySelector("a")?.focus();
    }
  }, [all, last.length]);
  const reports = all ?? last;
  if (reports.length === 0) {
    return <p className="text-rock-800">{text.none}</p>;
  }
  // A column none of the reports has a value for, like the snow line in summer, is left out.
  const columns = [
    {
      key: "grade",
      label: messages.tour.grade,
      value: ({ grade }: ShownReport) => grade,
    },
    {
      key: "rating",
      label: text.conditions,
      value: ({ rating }: ShownReport) => rating && text.ratings[rating],
    },
    {
      key: "snow",
      label: text.snowFrom,
      value: ({ snowFromM }: ShownReport) => (snowFromM === null ? null : formatMeters(snowFromM, messages.intlLocale)),
    },
  ].filter(({ value }) => reports.some(value));
  return (
    <div className="text-rock-800">
      <p className="mb-1 text-rock-600">{text.note}</p>
      <table className="w-full max-w-2xl text-left">
        <thead>
          <tr className="border-b border-rock-200 text-xs text-rock-600">
            <th scope="col" className={`${cell} font-medium`}>
              {text.date}
            </th>
            {columns.map(({ key, label }) => (
              <th key={key} scope="col" className={`${cell} ${wide} font-medium`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={list}>
          {reports.map((report) => {
            const date = formatDate(report.date, messages.intlLocale);
            const values = columns.map(({ key, label, value }) => ({ key, label, value: value(report) }));
            return (
              <tr key={report.id} className="border-b border-rock-100">
                <td className={`${cell} tabular-nums sm:whitespace-nowrap`}>
                  <ExternalLink href={report.url} label={fill(text.reportLabel, { date })} messages={messages}>
                    {date}
                  </ExternalLink>
                  {/* On phones there is no room for columns. */}
                  <p className="text-xs text-rock-600 sm:hidden">
                    {values.flatMap(({ label, value }) => (value ? [`${label}: ${value}`] : [])).join(" · ")}
                  </p>
                </td>
                {values.map(({ key, value }) => (
                  <td key={key} className={`${cell} ${wide} tabular-nums`}>
                    {value ?? "–"}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {hasMore && !all && (
        <button
          type="button"
          // Not `disabled` while it loads, which would lose the focus.
          aria-busy={isAsked && !answer}
          onClick={() => setAsked(true)}
          className="mt-1 min-h-8 cursor-pointer py-1.5 text-glacier-600 hover:underline"
        >
          {text.showAll}
        </button>
      )}
      {answer?.data === null && <p role="alert">{text.loadError}</p>}
    </div>
  );
}

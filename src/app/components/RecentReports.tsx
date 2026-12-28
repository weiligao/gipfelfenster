"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Rating } from "@/lib/ratings";
import type { ConditionRating, ShownReport } from "@/lib/reports/recent";
import { ExternalLink } from "./ExternalLink";
import { RatingIcon } from "./WeatherIcons";
import { useJson } from "./useJson";

const cell = "py-2 pr-4 align-top max-sm:pr-3";
/** On narrow phones the headings are wider than their values. */
const head = `${cell} font-medium hyphens-auto`;

/** Camptocamp's five steps with the icons of the app's three; the word beside it stays the reporter's. */
const ICON: Record<ConditionRating, Rating> = {
  excellent: "good",
  good: "good",
  average: "fair",
  poor: "poor",
  awful: "poor",
};

/**
 * A tour's last reports, and all of them when one asks, as a table: the date, linked to the report on Camptocamp, the
 * reported difficulty and the reporter's rating of the conditions. Outings are CC BY-NC-ND, so nothing is derived from
 * them: no summary, no score.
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
  return (
    <div className="text-rock-800">
      <table className="w-full max-w-xl text-left">
        <thead>
          <tr className="border-b border-rock-200 text-xs text-rock-600">
            <th scope="col" className={head}>
              {text.date}
            </th>
            <th scope="col" className={head}>
              {messages.tour.grade}
            </th>
            <th scope="col" className={head}>
              {messages.tour.conditions}
            </th>
          </tr>
        </thead>
        <tbody ref={list}>
          {reports.map(({ id, url, grade, rating, ...report }) => {
            const date = formatDate(report.date, messages.intlLocale);
            return (
              <tr key={id} className="border-b border-rock-100">
                <td className={`${cell} tabular-nums`}>
                  <ExternalLink href={url} label={fill(text.reportLabel, { date })} messages={messages}>
                    {date}
                  </ExternalLink>
                </td>
                <td className={cell}>{grade ?? "–"}</td>
                <td className={cell}>
                  {rating ? (
                    <span className="inline-flex items-center gap-1.5">
                      <RatingIcon rating={ICON[rating]} />
                      {text.ratings[rating]}
                    </span>
                  ) : (
                    "–"
                  )}
                </td>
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

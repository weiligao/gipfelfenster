"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { ShownReport } from "@/lib/reports/recent";
import { ExternalLink } from "./ExternalLink";
import { useJson } from "./useJson";

/**
 * A tour's last reports, and all of them when one asks: the date and the reported difficulty, of the recent ones also
 * the reporter's rating of the conditions and the snow line, as how it was longer ago says nothing about today. Each
 * is linked to the report on Camptocamp, where its author's rating stands. Outings are CC BY-NC-ND, so nothing is
 * derived from them: no summary, no score.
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
  const list = useRef<HTMLUListElement>(null);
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
    <div className="space-y-2 text-rock-800">
      <ul ref={list} className="space-y-1">
        {reports.map(({ id, url, recent, grade, rating, snowFromM, ...report }) => {
          const date = formatDate(report.date, messages.intlLocale);
          const values = [
            grade && fill(text.grade, { grade }),
            recent && (rating ? fill(text.rating, { rating: text.ratings[rating] }) : text.noRating),
            recent &&
              snowFromM !== null &&
              fill(text.snowFrom, { elevation: formatMeters(snowFromM, messages.intlLocale) }),
          ].filter(Boolean);
          return (
            <li key={id}>
              <ExternalLink href={url} label={fill(text.reportLabel, { date })} messages={messages}>
                {date}
              </ExternalLink>
              {values.map((value) => ` · ${value}`)}
            </li>
          );
        })}
      </ul>
      {hasMore && !all && (
        <button
          type="button"
          // Not `disabled` while it loads, which would lose the focus.
          aria-busy={isAsked && !answer}
          onClick={() => setAsked(true)}
          className="min-h-8 cursor-pointer py-1.5 text-glacier-600 hover:underline"
        >
          {text.showAll}
        </button>
      )}
      {answer?.data === null && <p role="alert">{text.loadError}</p>}
    </div>
  );
}

import { formatDate, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Report } from "@/lib/reports/recent";
import type { Sourced } from "@/lib/sourced";
import { ExternalLink } from "./ExternalLink";

/**
 * A tour's recent reports, or its last one: date, the reporter's rating of the conditions and the snow
 * line, each linked to the report on Camptocamp, where its author's rating stands. Outings are
 * CC BY-NC-ND, so nothing is derived from them: no summary, no score.
 */
export function RecentReports({ reports, messages }: { reports: Sourced<Report[]>; messages: Messages }) {
  const text = messages.tour.reports;
  return (
    <div className="space-y-2 text-rock-800">
      {reports.value.length === 0 ? (
        <p>{text.none}</p>
      ) : (
        <ul className="space-y-1">
          {reports.value.map((report) => {
            const date = formatDate(report.date, messages.intlLocale);
            return (
              <li key={report.id}>
                <ExternalLink href={report.url} label={fill(text.reportLabel, { date })} messages={messages}>
                  {date}
                </ExternalLink>
                {" · "}
                {report.rating ? fill(text.rating, { rating: text.ratings[report.rating] }) : text.noRating}
                {report.snowFromM !== null &&
                  ` · ${fill(text.snowFrom, { elevation: formatMeters(report.snowFromM, messages.intlLocale) })}`}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

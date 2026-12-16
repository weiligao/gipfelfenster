import { formatDay, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { REPORT_DAYS, type Report } from "@/lib/reports/recent";
import type { Sourced } from "@/lib/sourced";
import { ExternalLink } from "./ExternalLink";

/**
 * A tour's reports of the last days: date, the reporter's rating of the conditions and the snow
 * line, each linked to the report on Camptocamp. Outings are CC BY-NC-ND, so nothing is
 * derived from them: no summary, no score.
 */
export function RecentReports({ reports, messages }: { reports: Sourced<Report[]>; messages: Messages }) {
  const text = messages.tour.reports;
  return (
    <div className="space-y-2 text-rock-800">
      {reports.value.length === 0 ? (
        <p>{fill(text.none, { days: REPORT_DAYS })}</p>
      ) : (
        <ul className="space-y-1">
          {reports.value.map((report) => {
            const date = formatDay(report.date, messages.intlLocale);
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
      <p className="text-rock-500">
        {reports.value.length > 0 && `${text.source} `}
        <ExternalLink href={reports.source.url} messages={messages}>
          {text.all}
        </ExternalLink>
      </p>
    </div>
  );
}

import type { TourSummary } from "@/lib/tours/summary";
import { fill, type Messages } from "@/lib/i18n";
import { ExternalLink } from "./ExternalLink";

/** The names of the tour's sources, without links: its own page has those. */
export function SourceNames({ tour }: { tour: TourSummary }) {
  return (
    <span className="block text-xs font-normal text-rock-600">
      {[tour, ...tour.similar].map(({ site }) => site).join(" · ")}
    </span>
  );
}

/** The tour's page at each source: its own first, then the others', with their titles where they differ. */
export function TourSources({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  return (
    <ul className="space-y-1 text-rock-800">
      {[tour, ...tour.similar].map(({ url, site, title }) => (
        <li key={url}>
          <ExternalLink href={url} label={fill(messages.tour.onSource, { title, source: site })} messages={messages}>
            {site}
          </ExternalLink>
          {title !== tour.title && ` · ${title}`}
        </li>
      ))}
    </ul>
  );
}

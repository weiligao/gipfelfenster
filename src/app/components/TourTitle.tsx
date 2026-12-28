import type { TourSummary } from "@/lib/tours/summary";
import { fill, type Messages } from "@/lib/i18n";
import { ExternalLink } from "./ExternalLink";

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

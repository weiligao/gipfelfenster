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

/** The tour's pages, each by its site's name: its own, then the other sources'. */
export function TourSources({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  return (
    <span className="block text-xs font-normal text-rock-600">
      {[tour, ...tour.similar].map(({ url, site, title }, index) => (
        <span key={url}>
          {index > 0 && " · "}
          <ExternalLink
            href={url}
            label={fill(messages.tour.onSource, { title, source: site })}
            messages={messages}
            className="inline-block min-h-6 py-1 text-glacier-600 hover:underline"
          >
            {site}
          </ExternalLink>
        </span>
      ))}
    </span>
  );
}

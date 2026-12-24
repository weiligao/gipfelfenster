import type { TourSummary } from "@/lib/tours/summary";
import { fill, type Messages } from "@/lib/i18n";
import { ExternalLink } from "./ExternalLink";

/** A tour's title, linked to its page at its source. */
export function TourTitle({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  return (
    <ExternalLink
      href={tour.url}
      hint={fill(messages.tour.onSource, { source: tour.site })}
      messages={messages}
      className="font-medium text-glacier-600 hover:underline"
    >
      {tour.title}
    </ExternalLink>
  );
}

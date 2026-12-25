import type { TourSummary } from "@/lib/tours/summary";
import { fill, type Messages } from "@/lib/i18n";
import { ExternalLink } from "./ExternalLink";
import { tourNote } from "./tour-texts";

/** A tour's title, linked to its page at its source, and what sets it apart from a day tour by public transport. */
export function TourTitle({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  const note = tourNote(tour, messages);
  return (
    <>
      <ExternalLink
        href={tour.url}
        hint={fill(messages.tour.onSource, { source: tour.site })}
        messages={messages}
        className="font-medium text-glacier-600 hover:underline"
      >
        {tour.title}
      </ExternalLink>
      {note && <span className="block text-xs font-normal text-rock-600">{note}</span>}
    </>
  );
}

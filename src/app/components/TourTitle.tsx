import type { SimilarTour, TourSummary } from "@/lib/tours/summary";
import { fill, type Messages } from "@/lib/i18n";
import { isMapOnly } from "@/lib/tours/sources";
import { ExternalLink } from "./ExternalLink";
import { TitleText } from "./TitleText";

function PageLink({ page: { url, site, title }, messages }: { page: SimilarTour; messages: Messages }) {
  return (
    <ExternalLink href={url} label={fill(messages.tour.onSource, { title, source: site })} messages={messages}>
      {site}
    </ExternalLink>
  );
}

/**
 * The tour's descriptions: its page at each source, its own first, then the others', with their titles where they
 * differ. A source without a page for it links to a map, which describes nothing and so stands apart.
 */
export function TourSources({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  const pages: SimilarTour[] = [tour, ...tour.similar];
  const descriptions = pages.filter(({ url }) => !isMapOnly(url));
  const maps = pages.filter(({ url }) => isMapOnly(url));
  return (
    <div className="space-y-1 text-rock-800">
      {descriptions.length > 0 ? (
        <ul className="space-y-1">
          {descriptions.map((page) => (
            <li key={page.url}>
              <PageLink page={page} messages={messages} />
              {page.title !== tour.title && (
                <>
                  {" · "}
                  <TitleText of={page} messages={messages} />
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>{messages.tour.noDescription}</p>
      )}
      {maps.map((page) => (
        <p key={page.url}>
          {messages.tour.mapSource} <PageLink page={page} messages={messages} />
        </p>
      ))}
    </div>
  );
}

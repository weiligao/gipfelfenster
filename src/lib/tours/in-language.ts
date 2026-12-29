import type { Locale } from "../i18n";
import type { SameTourLink, Tour, TourSourceLink } from "./loaded";
import { titleIn } from "./titles";

/** Camptocamp's page in the title's language; the other sources' addresses are translated where they are linked. */
function pageIn<T extends TourSourceLink>(link: T, locale: Locale): T {
  return link.source === "camptocamp" ? { ...link, url: link.url.replace(/\/[a-z]{2}$/, `/${locale}`) } : link;
}

function sameTourIn(link: SameTourLink, locale: Locale): SameTourLink {
  const shown = titleIn(link, locale);
  return shown ? { ...pageIn(link, locale), shown } : link;
}

/**
 * The tours with the titles to show in a language. `title` stays: the stages, the variants and the target are worked out
 * from it, so they are the same in every language.
 */
export function inLanguage(tours: readonly Tour[], locale: Locale): Tour[] {
  return tours.map((tour) => {
    const shown = titleIn(tour, locale);
    const alsoAt = tour.alsoAt.map((link) => sameTourIn(link, locale));
    if (!shown) {
      return alsoAt.some((link, i) => link !== tour.alsoAt[i]) ? { ...tour, alsoAt } : tour;
    }
    const [primary, ...others] = tour.sources;
    return { ...tour, shown, alsoAt, sources: [pageIn(primary, locale), ...others] };
  });
}

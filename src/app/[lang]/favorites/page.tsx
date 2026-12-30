import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BackToHomeLink } from "@/app/components/BackToHomeLink";
import { BrandHeader } from "@/app/components/BrandHeader";
import { Disclaimer } from "@/app/components/Disclaimer";
import { FavoriteCard, GoneFavorite } from "@/app/components/FavoriteCard";
import { RememberedStation } from "@/app/components/RememberedStation";
import { StationSelect } from "@/app/components/StationSelect";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { getMessages, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { parseTourSearch, swissDate, TEXT_PARAM } from "@/lib/tour-search";
import { sortFavorites, type FavoriteSort } from "@/lib/tours/favorites";
import { favoritesOfVisitor } from "@/server/favorites";
import { searchFavorites } from "@/server/search";

/** The visitor's favorites of every tour type on every day with a forecast, whatever the filters say. */

export async function generateMetadata() {
  const locale = await pageLocale();
  const { title, metaDescription: description } = getMessages(locale).favorites;
  return pageMetadata({ locale, path: "/favorites", title, description, noindex: true });
}

const SORTS: readonly FavoriteSort[] = ["day", "name"];

function favoritesPath(sort: FavoriteSort, from: string | null): string {
  const params = new URLSearchParams({ ...(sort === "name" && { sort }), ...(from !== null && { from }) });
  return `/favorites${params.size > 0 ? `?${params}` : ""}`;
}

/** The first favorites are found by name: the search looks at all tours, whatever the filters say. */
function NoFavorites({ messages }: { messages: Messages }) {
  const text = messages.favorites;
  return (
    <div className="space-y-4 rounded-lg border border-rock-200 bg-surface px-4 py-6">
      <p className="text-rock-700">{text.empty}</p>
      <form action={localePath(messages.locale, "/")} className="flex max-w-md gap-2">
        <input
          type="search"
          name={TEXT_PARAM}
          required
          aria-label={messages.filters.search}
          placeholder={messages.filters.search}
          className="min-h-10 min-w-0 flex-1 rounded-md border border-rock-300 bg-surface px-3 text-sm text-rock-900"
        />
        <button
          type="submit"
          className="min-h-10 cursor-pointer rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent-strong"
        >
          {text.search}
        </button>
      </form>
    </div>
  );
}

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [locale, query, requestHeaders] = await Promise.all([pageLocale(), searchParams, headers()]);
  const messages = getMessages(locale);
  const text = messages.favorites;
  const { from } = parseTourSearch(query);
  const sort: FavoriteSort = query.sort === "name" ? "name" : "day";
  const favorites = await favoritesOfVisitor({ headers: requestHeaders });
  if (favorites === "signedOut") {
    const next = localePath(locale, favoritesPath(sort, from));
    redirect(`${localePath(locale, "/login")}?next=${encodeURIComponent(next)}`);
  }
  const today = swissDate(new Date());
  const found =
    favorites !== "failed" && favorites.tours.length > 0
      ? await searchFavorites(favorites.tours, from, today, locale)
      : null;
  const isEmpty = favorites !== "failed" && favorites.tours.length + favorites.gone.length === 0;
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6">
        <div>
          <BackToHomeLink messages={messages} />
          <h1 tabIndex={-1} className="text-2xl font-bold text-rock-900">
            {text.title}
          </h1>
        </div>
        {favorites === "failed" && (
          <p role="alert" className="text-rock-700">
            {text.unavailable}
          </p>
        )}
        {isEmpty && <NoFavorites messages={messages} />}
        {found && (
          <>
            <RememberedStation />
            <Disclaimer messages={messages} />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <nav aria-labelledby="sort-label" className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span id="sort-label" className="text-sm font-medium text-rock-600">
                  {messages.sort.label}
                </span>
                <ul className="inline-flex rounded-md border border-rock-300 bg-surface p-0.5 text-sm font-medium">
                  {SORTS.map((choice) => (
                    <li key={choice}>
                      <Link
                        href={localePath(locale, favoritesPath(choice, from))}
                        replace
                        scroll={false}
                        prefetch={false}
                        aria-current={choice === sort ? "page" : undefined}
                        className={`inline-flex min-h-8 items-center rounded px-4 ${choice === sort ? "bg-accent text-white" : "text-rock-700 hover:bg-rock-100"}`}
                      >
                        {text.sorts[choice]}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              {/* On phones the field takes the rest of a line of its own. */}
              <div className="grid grid-cols-[auto_minmax(0,24rem)] gap-x-3 max-sm:w-full">
                <StationSelect station={found.origin} messages={messages} />
              </div>
            </div>
          </>
        )}
        {favorites !== "failed" && !isEmpty && (
          <ul className="space-y-3">
            {sortFavorites(found?.tours ?? [], sort).map((tour) => (
              <FavoriteCard
                key={tour.id}
                tour={tour}
                today={today}
                from={from}
                place={favoritesPath(sort, from)}
                messages={messages}
              />
            ))}
            {favorites.gone.map((tour) => (
              <GoneFavorite key={tour.id} tour={tour} messages={messages} />
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

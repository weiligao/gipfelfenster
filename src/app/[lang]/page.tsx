import type { Metadata } from "next";
import { headers } from "next/headers";
import { formatDay } from "@/lib/format";
import { fill, getMessages } from "@/lib/i18n";
import { dateChoices, parseTourSearch, swissDate, tourSearchQuery } from "@/lib/tour-search";
import { visitorMarks } from "@/server/favorites";
import { countOtherActivities, searchDay } from "@/server/search";
import { pageLocale } from "@/app/page-locale";
import { BrandHeader } from "@/app/components/BrandHeader";
import { Disclaimer } from "@/app/components/Disclaimer";
import { Filters } from "@/app/components/Filters";
import { Intro } from "@/app/components/Intro";
import { SearchShell } from "@/app/components/SearchShell";
import { ScrollToTop } from "@/app/components/ScrollToTop";
import { TourTable } from "@/app/components/TourTable";
import { ViewSwitch } from "@/app/components/ViewSwitch";
import { MapLoader } from "@/app/components/map/MapLoader";

/** The layout's, but an address that names no language, such as "/nothing-here", gets the title of a page not found. */
export async function generateMetadata(): Promise<Metadata> {
  await pageLocale();
  return {};
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await pageLocale();
  const messages = getMessages(locale);
  const search = parseTourSearch(await searchParams);
  const today = swissDate(new Date());
  const marks = await visitorMarks({ headers: await headers() });
  const [day, others] = await Promise.all([
    searchDay(search, today, locale, { withLeftOut: true, ...marks }),
    countOtherActivities(search, locale),
  ]);
  const { results, origin } = day;
  return (
    <>
      <BrandHeader messages={messages} isHome />
      <main id="main-content" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6">
        <Disclaimer messages={messages}>
          <Intro messages={messages} />
        </Disclaimer>
        <section aria-labelledby="results-title" className="rounded-lg border border-rock-200 bg-surface">
          <SearchShell
            filters={
              <Filters
                search={search}
                origin={origin}
                counts={{ shown: results.total, total: results.available }}
                others={others}
                messages={messages}
                today={today}
                dates={dateChoices(today, day.travelDates?.lastDate ?? null, day.date)}
              />
            }
          >
            {!day.withTravel && (
              <p role="status" className="border-b border-rock-200 bg-rock-50 px-4 py-3 text-sm text-rock-700">
                {fill(messages.results.noTravel, { date: formatDay(day.date, messages.intlLocale) })}
              </p>
            )}
            {marks === null && (
              <p role="status" className="border-b border-rock-200 bg-rock-50 px-4 py-3 text-sm text-rock-700">
                {messages.favorites.loadFailed}
              </p>
            )}
            <ViewSwitch search={search} messages={messages} />
            {search.view === "map" ? (
              <MapLoader
                search={search}
                withTravel={day.withTravel}
                withWeather={day.withWeather}
                forecast={day.forecast}
                bulletin={day.bulletin}
                messages={messages}
              />
            ) : (
              <TourTable
                // A new search starts a new list: drop the rows "Mehr anzeigen" appended.
                key={tourSearchQuery(search, results.page)}
                results={results}
                search={search}
                messages={messages}
                withTravel={day.withTravel}
                withWeather={day.withWeather}
                withHide={marks?.isSignedIn ?? false}
              />
            )}
          </SearchShell>
        </section>
      </main>
      <ScrollToTop label={messages.common.scrollToTop} />
    </>
  );
}

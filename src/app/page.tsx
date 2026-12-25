import { formatDay } from "@/lib/format";
import { fill, getMessages } from "@/lib/i18n";
import { dateChoices, parseTourSearch, swissDate, tourSearchQuery } from "@/lib/tour-search";
import { searchDay } from "@/server/search";
import { BrandHeader } from "./components/BrandHeader";
import { Filters } from "./components/Filters";
import { SearchShell } from "./components/SearchShell";
import { ScrollToTop } from "./components/ScrollToTop";
import { TourTable } from "./components/TourTable";
import { ViewSwitch } from "./components/ViewSwitch";
import { MapLoader } from "./components/map/MapLoader";
import { WarningIcon } from "./components/WarningIcon";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const messages = getMessages("de");
  const search = parseTourSearch(await searchParams);
  const today = swissDate(new Date());
  const day = await searchDay(search, today);
  const { results, origin } = day;
  return (
    <>
      <BrandHeader messages={messages} isHome />
      <main id="main-content" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6">
        <aside
          aria-label={messages.disclaimer.title}
          className="flex items-start gap-3 rounded-lg border border-rock-200 bg-surface px-4 py-3 text-sm text-rock-700"
        >
          <WarningIcon className="mt-px h-5 w-5" />
          <p>{messages.disclaimer.text}</p>
        </aside>
        <section aria-labelledby="results-title" className="rounded-lg border border-rock-200 bg-surface">
          <SearchShell
            filters={
              <Filters
                search={search}
                origin={origin}
                dayChoices={results.dayChoices}
                counts={{ shown: results.total, total: results.available }}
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
            <ViewSwitch search={search} messages={messages} />
            {search.view === "map" ? (
              <MapLoader
                search={search}
                withTravel={day.withTravel}
                withWeather={day.withWeather}
                messages={messages}
              />
            ) : (
              <TourTable
                // A new search starts a new list: drop the rows "Mehr anzeigen" appended.
                key={tourSearchQuery(search, results.page)}
                results={results}
                search={search}
                messages={messages}
                origin={origin}
                date={day.date}
                withTravel={day.withTravel}
                withWeather={day.withWeather}
              />
            )}
          </SearchShell>
        </section>
      </main>
      <ScrollToTop label={messages.common.scrollToTop} />
    </>
  );
}

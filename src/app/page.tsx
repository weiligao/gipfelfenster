import { formatDay } from "@/lib/format";
import { fill, getMessages } from "@/lib/i18n";
import { dateChoices, parseTourSearch, swissDate, tourSearchQuery } from "@/lib/tour-search";
import { ORIGINS } from "@/lib/travel/origins";
import { searchDay } from "@/server/search";
import { BrandHeader } from "./components/BrandHeader";
import { Filters } from "./components/Filters";
import { SearchShell } from "./components/SearchShell";
import { TourTable } from "./components/TourTable";
import { WarningIcon } from "./components/WarningIcon";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const messages = getMessages("de");
  const search = parseTourSearch(await searchParams);
  const today = swissDate(new Date());
  // The public site's origin; user-chosen home stations come later (docs/ROADMAP.md).
  const origin = ORIGINS[0];
  const day = await searchDay(search, origin, today);
  const { results } = day;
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
            {!day.withWeather && (
              <p role="status" className="border-b border-rock-200 bg-rock-50 px-4 py-3 text-sm text-rock-700">
                {fill(messages.results.noForecast, { date: formatDay(day.date, messages.intlLocale) })}
              </p>
            )}
            <TourTable
              // A new search starts a new list: drop the rows "Mehr anzeigen" appended.
              key={tourSearchQuery(search, results.page)}
              results={results}
              search={search}
              messages={messages}
              origin={origin.name}
              withTravel={day.withTravel}
              withWeather={day.withWeather}
            />
          </SearchShell>
        </section>
      </main>
    </>
  );
}

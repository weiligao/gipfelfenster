import { formatDate } from "@/lib/format";
import { fill, getMessages } from "@/lib/i18n";
import { parseTourSearch } from "@/lib/tour-search";
import { searchTours } from "@/server/catalogue/tours";
import { appDb } from "@/server/db/client";
import { BrandHeader } from "./components/BrandHeader";
import { Filters } from "./components/Filters";
import { SearchShell } from "./components/SearchShell";
import { TourTable } from "./components/TourTable";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const messages = getMessages("de");
  const search = parseTourSearch(await searchParams);
  const results = await searchTours(appDb(), search);
  return (
    <>
      <BrandHeader messages={messages} isHome />
      <main id="main-content" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6">
        <aside
          aria-labelledby="disclaimer-title"
          className="flex items-start gap-3 rounded-lg border border-rock-200 bg-surface px-4 py-3 text-sm text-rock-700"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-px h-5 w-5 shrink-0">
            <path
              d="M12 2.5 1.5 21h21L12 2.5Z"
              fill="var(--color-sun)"
              stroke="#8a5a00"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <path d="M12 9v5.5" stroke="#18211f" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="12" cy="17.6" r="1.3" fill="#18211f" />
          </svg>
          <div>
            <h2 id="disclaimer-title" className="inline font-semibold text-rock-900">
              {messages.disclaimer.title}
            </h2>
            : {messages.disclaimer.text}
          </div>
        </aside>
        <div>
          <section aria-labelledby="results-title" className="rounded-lg border border-rock-200 bg-surface">
            <SearchShell
              filters={
                <Filters
                  search={search}
                  counts={{ shown: results.total, total: results.available }}
                  messages={messages}
                />
              }
            >
              <TourTable results={results} search={search} messages={messages} />
            </SearchShell>
          </section>
          <p className="mt-2 text-right text-xs text-rock-500">
            {results.catalogueAsOf
              ? fill(messages.results.catalogueAsOf, {
                  date: formatDate(results.catalogueAsOf, messages.intlLocale),
                })
              : messages.results.catalogueMissing}
          </p>
        </div>
      </main>
    </>
  );
}

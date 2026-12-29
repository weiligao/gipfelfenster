"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useOptimistic, useTransition, type ReactNode } from "react";
import { localePath } from "@/lib/i18n/locales";
import { useMessages } from "./LocaleProvider";

/** `step` adds a step to the browser's history, so Back undoes it; without it the URL is replaced. */
type ApplySearch = (query: string, options?: { step: boolean }) => void;

const SearchContext = createContext<ApplySearch>(() => {});
const UpcomingContext = createContext<string | null>(null);

/** Applies a search: changes the URL, and the server renders the matching tours. */
export function useApplySearch() {
  return use(SearchContext);
}

/** The query applied while the server still renders its results; null otherwise. */
export function useUpcomingQuery() {
  return use(UpcomingContext);
}

/**
 * Holds the filters and the results. Changing a filter changes the URL without a full
 * page load; the results stay visible, dimmed and marked busy, until the new ones arrive.
 */
export function SearchShell({ filters, children }: { filters: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const { locale } = useMessages();
  const [pending, startTransition] = useTransition();
  const [upcoming, setUpcoming] = useOptimistic<string | null>(null);
  const apply = useCallback<ApplySearch>(
    (query, { step } = { step: false }) =>
      startTransition(() => {
        setUpcoming(query);
        (step ? router.push : router.replace)(localePath(locale, `/${query}`), { scroll: false });
      }),
    [router, setUpcoming, locale],
  );
  return (
    <SearchContext value={apply}>
      {filters}
      <div aria-busy={pending} className={`transition-opacity ${pending ? "opacity-60" : ""}`}>
        <UpcomingContext value={upcoming}>{children}</UpcomingContext>
      </div>
    </SearchContext>
  );
}

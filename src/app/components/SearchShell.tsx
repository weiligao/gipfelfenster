"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useTransition, type ReactNode } from "react";

/** `step` adds a step to the browser's history, so Back undoes it; without it the URL is replaced. */
type ApplySearch = (query: string, options?: { step: boolean }) => void;

const SearchContext = createContext<ApplySearch>(() => {});

/** Applies a search: changes the URL, and the server renders the matching tours. */
export function useApplySearch() {
  return use(SearchContext);
}

/**
 * Holds the filters and the results. Changing a filter changes the URL without a full
 * page load; the results stay visible, dimmed and marked busy, until the new ones arrive.
 */
export function SearchShell({ filters, children }: { filters: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const apply = useCallback<ApplySearch>(
    (query, { step } = { step: false }) =>
      startTransition(() => (step ? router.push : router.replace)(`/${query}`, { scroll: false })),
    [router],
  );
  return (
    <SearchContext value={apply}>
      {filters}
      <div aria-busy={pending} className={`transition-opacity ${pending ? "opacity-60" : ""}`}>
        {children}
      </div>
    </SearchContext>
  );
}

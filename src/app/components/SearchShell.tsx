"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useTransition, type ReactNode } from "react";

const SearchContext = createContext<(query: string) => void>(() => {});

/** Applies a search: replaces the URL, and the server renders the matching tours. */
export function useApplySearch() {
  return use(SearchContext);
}

/**
 * Holds the filters and the results. Changing a filter replaces the URL without a full
 * page load; the results stay visible, dimmed and marked busy, until the new ones arrive.
 */
export function SearchShell({ filters, children }: { filters: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const apply = useCallback(
    (query: string) => startTransition(() => router.replace(`/${query}`, { scroll: false })),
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

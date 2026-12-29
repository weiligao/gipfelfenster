"use client";

import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locales";
import { tourSearchQuery, type ResultView, type TourSearch } from "@/lib/tour-search";
import { useApplySearch } from "./SearchShell";

const VIEWS: readonly ResultView[] = ["list", "map"];

/** Switches the results between the list and the map: two links, so the list also opens without JavaScript. */
export function ViewSwitch({ search, messages }: { search: TourSearch; messages: Messages }) {
  const apply = useApplySearch();
  const text = messages.map;
  return (
    <nav aria-label={text.view} className="border-b border-rock-200 px-4 py-2">
      <ul className="inline-flex rounded-md border border-rock-300 p-0.5 text-sm font-medium">
        {VIEWS.map((view) => {
          const current = search.view === view;
          const query = tourSearchQuery({ ...search, view });
          return (
            <li key={view}>
              <a
                href={localePath(messages.locale, `/${query}`)}
                aria-current={current ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  if (!current) {
                    apply(query, { step: true });
                  }
                }}
                className={`inline-flex min-h-8 items-center rounded px-4 ${current ? "bg-accent text-white" : "text-rock-700 hover:bg-rock-100"}`}
              >
                {text.views[view]}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

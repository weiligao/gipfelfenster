"use client";

import { useEffect, useRef } from "react";
import {
  ACTIVITY_SLUG,
  BARRIER_FREE_PARAM,
  parseTourSearch,
  RANGE_PARAMS,
  REMEMBER_PARAM,
  TEXT_PARAM,
} from "@/lib/tour-search";

/** The `localStorage` key; the privacy page names it. */
const FILTERS_KEY = "filters";

/**
 * The query without the day, the text searched for, the page, the view and the chosen tour: those aren't remembered. The map loads its
 * tiles from swisstopo, so it only opens when the visitor asks for it. The season's default activity isn't either, so it
 * changes with the season; with a grade it is, as each activity has its own scale, and with barrier-free trails, which only hikes have.
 */
function remembered(query: string): string {
  const params = new URLSearchParams(query);
  params.delete("date");
  params.delete(TEXT_PARAM);
  params.delete("page");
  params.delete("view");
  params.delete("tour");
  const graded = [RANGE_PARAMS.grade.min, RANGE_PARAMS.grade.max, BARRIER_FREE_PARAM].some((name) => params.has(name));
  if (!graded && params.get("activity") === ACTIVITY_SLUG[parseTourSearch({}).activity]) {
    params.delete("activity");
  }
  return params.toString();
}

function read(): string | null {
  try {
    return localStorage.getItem(FILTERS_KEY);
  } catch {
    // Storage blocked by the browser: nothing remembered.
    return null;
  }
}

/** The station the filters were last used with; null for the default one. */
export function rememberedStation(): string | null {
  return new URLSearchParams(read() ?? "").get("from");
}

function write(value: string): void {
  try {
    localStorage.setItem(FILTERS_KEY, value);
  } catch {
    // Storage blocked or full: the filters just aren't remembered.
  }
}

/**
 * Remembers the filters in the browser (never on the server). On a visit whose URL sets
 * no filter (at most a day), `restore` gets the remembered ones and returns the query it
 * applied (stored filters can hold parameters that no longer exist); after that, every
 * change of `query` is stored. The URL stays the search: links keep working as sent. One with `REMEMBER_PARAM` is
 * stored only once the visitor changes a filter.
 */
export function useRememberedFilters(query: string, restore: (query: string) => string): void {
  // What is being restored: don't overwrite it with the defaults rendered meanwhile.
  const pending = useRef<string | null>(null);
  const started = useRef(false);
  // The query of a link that isn't to be remembered, until it changes; undefined before the first look.
  const skipped = useRef<string | null>(undefined);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const stored = read();
    if (stored && [...params.keys()].every((key) => key === "date")) {
      const merged = new URLSearchParams(stored);
      const date = params.get("date");
      if (date) {
        merged.set("date", date);
      }
      pending.current = remembered(restore(`?${merged.toString()}`));
    }
  }, [restore]);

  useEffect(() => {
    const current = remembered(query);
    if (pending.current !== null) {
      if (current !== pending.current) {
        return;
      }
      pending.current = null;
    }
    if (skipped.current === undefined) {
      const skips = new URLSearchParams(window.location.search).get(REMEMBER_PARAM) === "no";
      skipped.current = skips ? current : null;
    }
    if (current === skipped.current) {
      return;
    }
    skipped.current = null;
    write(current);
  }, [query]);
}

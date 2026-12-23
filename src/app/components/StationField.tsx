"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { TravelStop } from "@/lib/travel/stop";
import { MIN_QUERY } from "@/lib/travel/stop-search";

interface Found {
  query: string;
  stops: TravelStop[];
  failed: boolean;
}

/** Wait this long after the last key before asking for suggestions. */
const TYPING_PAUSE_MS = 200;

/**
 * The station travel starts from: a text field that suggests Swiss stops as you type, from
 * `/api/stops`, in a list below it (the ARIA combobox pattern: arrow keys move through the
 * list, Enter picks, Escape closes). A name that is one of the suggestions sets the station,
 * whether picked from the list, typed or pasted before its suggestions arrived; anything else
 * typed goes back to the station's name when the field loses focus. The × empties the field.
 * When nothing matches, or the request failed, a status line below says so instead of the list.
 */
export function StationField({
  station,
  text: labels,
  onPick,
}: {
  station: TravelStop;
  text: { label: string; clear: string; none: string; failed: string };
  onPick: (stop: TravelStop) => void;
}) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(station.name);
  /** The suggestions, the query they answer, and whether asking for them failed. */
  const [found, setFound] = useState<Found>({ query: "", stops: [], failed: false });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const query = text.trim();
  const suggestions = found.stops;
  const answered = found.query === query;
  const showAnswer = open && query.length >= MIN_QUERY && answered && query !== station.name;
  const showList = showAnswer && suggestions.length > 0;
  let status = "";
  if (showAnswer && !showList) {
    status = found.failed ? labels.failed : labels.none;
  }

  /** Sets the station if `value` names one of `listed`; whether it did. */
  const pickListed = (value: string, listed: readonly TravelStop[]) => {
    const picked = listed.find((stop) => stop.name === value.trim());
    if (picked) {
      onPick(picked);
    }
    return picked !== undefined;
  };
  // The name may be complete before its suggestions arrive (pasted, or typed fast).
  const suggest = useEffectEvent((answer: Found) => {
    setFound(answer);
    setActive(-1);
    pickListed(text, answer.stops);
  });

  useEffect(() => {
    if (query.length < MIN_QUERY || query === station.name) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/stops?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error(`GET /api/stops: ${response.status}`);
          }
          return (await response.json()) as TravelStop[];
        })
        .then((stops) => suggest({ query, stops, failed: false }))
        // Offline, or the server failed: say so; the next key asks again. Aborted by the next key: nothing.
        .catch(() => {
          if (!controller.signal.aborted) {
            suggest({ query, stops: [], failed: true });
          }
        });
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, station.name]);

  // The list scrolls when it is taller than its cap: keep the highlighted stop in sight.
  useEffect(() => {
    if (active >= 0) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [active, listId]);

  const choose = (stop: TravelStop) => {
    setText(stop.name);
    setOpen(false);
    onPick(stop);
  };

  return (
    <div className="relative w-full max-w-sm">
      <input
        ref={input}
        type="text"
        name="station"
        role="combobox"
        aria-label={labels.label}
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(-1);
          pickListed(event.target.value, answered ? suggestions : []);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            const last = suggestions.length - 1;
            setActive((index) => (event.key === "ArrowDown" ? Math.min(index + 1, last) : Math.max(index - 1, 0)));
          } else if (event.key === "Enter" && showList && suggestions[active]) {
            // Picks the highlighted stop instead of submitting the filters.
            event.preventDefault();
            choose(suggestions[active]);
          } else if (event.key === "Escape") {
            if (showList) {
              setOpen(false);
            } else {
              setText(station.name);
            }
          }
        }}
        onBlur={() => {
          setOpen(false);
          if (!pickListed(text, answered ? suggestions : [])) {
            setText(station.name);
          }
        }}
        className="w-full rounded-md border border-rock-200 bg-surface py-1 pr-8 pl-2 text-sm text-rock-800 hover:border-rock-300"
      />
      {text !== "" && (
        <button
          type="button"
          aria-label={labels.clear}
          // Keeps the focus in the field, so typing can start at once.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setText("");
            setOpen(false);
            input.current?.focus();
          }}
          className="absolute inset-y-0 right-0 flex w-8 cursor-pointer items-center justify-center rounded-r-md text-rock-500 hover:text-rock-800"
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
      <div
        id={listId}
        role="listbox"
        aria-label={labels.label}
        hidden={!showList}
        className="absolute top-full right-0 left-0 z-20 mt-1 max-h-64 overflow-auto rounded-md border border-rock-200 bg-surface py-1 text-sm shadow-lg"
      >
        {suggestions.map((stop, index) => (
          <div
            key={stop.id}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            // Never focused: the field keeps the focus and points here (aria-activedescendant).
            tabIndex={-1}
            // Before the field's blur, which would close the list first.
            onMouseDown={(event) => {
              event.preventDefault();
              choose(stop);
            }}
            onMouseEnter={() => setActive(index)}
            className={`cursor-pointer px-3 py-1.5 text-rock-800 ${index === active ? "bg-rock-100" : ""}`}
          >
            {stop.name}
          </div>
        ))}
      </div>
      {/* Outside the listbox, which holds only options; always in the page, so it is announced. */}
      <p
        role="status"
        className={
          status === ""
            ? "sr-only"
            : "absolute top-full right-0 left-0 z-20 mt-1 rounded-md border border-rock-200 bg-surface px-3 py-1.5 text-sm text-rock-600 shadow-lg"
        }
      >
        {status}
      </p>
    </div>
  );
}

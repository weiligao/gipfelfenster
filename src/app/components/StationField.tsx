"use client";

import { useEffect, useId, useState } from "react";
import type { TravelStop } from "@/lib/travel/stop";
import { MIN_QUERY } from "@/lib/travel/stop-search";

/** Wait this long after the last key before asking for suggestions. */
const TYPING_PAUSE_MS = 200;

/**
 * The station travel starts from: a text field that suggests Swiss stops as you type, from
 * `/api/stops`, in a native list (`datalist`), so keyboards and screen readers handle it like
 * any input. Choosing a suggestion sets the station; anything else typed goes back to the
 * station's name when the field loses focus.
 */
export function StationField({
  station,
  label,
  onPick,
  className,
}: {
  station: TravelStop;
  label: string;
  onPick: (stop: TravelStop) => void;
  className: string;
}) {
  const listId = useId();
  const [text, setText] = useState(station.name);
  const [suggestions, setSuggestions] = useState<TravelStop[]>([]);
  const query = text.trim();

  useEffect(() => {
    if (query.length < MIN_QUERY || query === station.name) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/stops?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then((response) => (response.ok ? (response.json() as Promise<TravelStop[]>) : []))
        .then(setSuggestions)
        // Aborted by the next key, or offline: the suggestions shown stay.
        .catch(() => undefined);
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, station.name]);

  return (
    <>
      <input
        type="text"
        name="station"
        list={listId}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setText(event.target.value);
          const picked = suggestions.find((stop) => stop.name === event.target.value);
          if (picked) {
            onPick(picked);
          }
        }}
        onBlur={() => {
          if (!suggestions.some((stop) => stop.name === text)) {
            setText(station.name);
          }
        }}
        className={className}
      />
      <datalist id={listId}>
        {suggestions.map((stop) => (
          <option key={stop.id} value={stop.name} />
        ))}
      </datalist>
    </>
  );
}

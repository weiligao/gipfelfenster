import { useRef } from "react";
import type { Messages } from "@/lib/i18n";
import { MAX_TEXT, TEXT_PARAM } from "@/lib/tour-search";

/** Finds tours by title or target among those the filters leave. The × empties the field. */
export function SearchField({
  value,
  onChange,
  text,
}: {
  value: string;
  onChange: (value: string) => void;
  text: Messages["filters"];
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div role="search" className="relative w-full max-w-sm">
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-2 my-auto h-4 w-4 text-rock-500"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" d="m20 20-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" />
      </svg>
      <input
        ref={input}
        type="text"
        enterKeyHint="search"
        name={TEXT_PARAM}
        aria-label={text.search}
        placeholder={text.search}
        autoComplete="off"
        spellCheck={false}
        maxLength={MAX_TEXT}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-8 w-full rounded-md border border-rock-200 bg-surface py-1 pr-8 pl-8 text-sm text-rock-800 placeholder:text-rock-500 hover:border-rock-300"
      />
      {value !== "" && (
        <button
          type="button"
          aria-label={text.searchClear}
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          className="absolute inset-y-0 right-0 flex w-8 cursor-pointer items-center justify-center rounded-r-md text-rock-500 hover:text-rock-800"
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
    </div>
  );
}

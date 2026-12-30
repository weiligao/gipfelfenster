import { useRef } from "react";
import type { Messages } from "@/lib/i18n";
import { MAX_TEXT, TEXT_PARAM } from "@/lib/tour-search";
import { FIELD, FIELD_END } from "../field";

/** Finds tours by title or target, also those the filters leave out. The × empties the field. */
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
        className={`${FIELD} min-h-8 pl-8! placeholder:text-rock-500`}
      />
      {value !== "" && (
        <button
          type="button"
          aria-label={text.searchClear}
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          className={`${FIELD_END} cursor-pointer rounded-r-md hover:text-rock-800`}
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
    </div>
  );
}

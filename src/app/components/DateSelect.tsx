"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { Messages } from "@/lib/i18n";

/** The day of a tour's page: choosing one shows the tour on it; without JavaScript, with the button. */
export function DateSelect({
  label,
  date,
  dates,
  fields,
  messages,
}: {
  label: string;
  date: string;
  /** Each with the page on that day. */
  dates: readonly { date: string; label: string; href: string }[];
  /** The page's other parameters, for the form without JavaScript. */
  fields: Record<string, string | null>;
  messages: Messages;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <form method="get" className="flex items-center gap-2" aria-busy={pending}>
      {Object.entries(fields).map(
        ([name, value]) => value !== null && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <label htmlFor="tour-date" className="text-sm font-medium text-rock-600">
        {label}
      </label>
      <select
        id="tour-date"
        name="date"
        // A new day renders the page anew, and a chosen one shows at once.
        key={date}
        defaultValue={date}
        onChange={(event) => {
          const chosen = dates.find((choice) => choice.date === event.target.value);
          if (chosen) {
            startTransition(() => router.replace(chosen.href, { scroll: false }));
          }
        }}
        className={`min-h-8 cursor-pointer rounded-md border border-rock-300 bg-surface px-2 py-1 text-sm text-rock-800 ${pending ? "opacity-60" : ""}`}
      >
        {dates.map((choice) => (
          <option key={choice.date} value={choice.date}>
            {choice.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="rounded-md border border-rock-300 bg-surface px-3 py-1 text-sm text-rock-700">
          {messages.filters.apply}
        </button>
      </noscript>
    </form>
  );
}

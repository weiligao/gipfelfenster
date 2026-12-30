"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import type { HiddenTour } from "@/lib/tours/summary";
import { TitleText } from "./TitleText";
import { toggleMark, useMarks } from "./useMarks";

/** The tours the visitor hides, each with a button to show it again. */
export function HiddenTours({
  tours,
  isPage = false,
  messages,
}: {
  /** Null when they couldn't be loaded. */
  tours: readonly HiddenTour[] | null;
  /** The content of their own page with its title, also without any; otherwise folded up below the list, if there are any. */
  isPage?: boolean;
  messages: Messages;
}) {
  const router = useRouter();
  const marks = useMarks();
  const name = useRef<HTMLHeadingElement>(null);
  const text = messages.hidden;
  // One shown again goes at once, and is back if it couldn't be saved or is hidden anew.
  const [shownAgain, setShownAgain] = useState<ReadonlySet<number>>(new Set());
  const left = (tours ?? []).filter(({ id }) => !shownAgain.has(id) || marks.get(id) === "hidden");
  const show = async (tour: HiddenTour) => {
    // Its button goes with it.
    name.current?.focus();
    setShownAgain(new Set([...shownAgain, tour.id]));
    await toggleMark("hidden", tour, () => undefined);
    router.refresh();
  };
  const list = (
    <ul className="mt-1 divide-y divide-rock-200">
      {left.map((tour) => (
        <li key={tour.id} className="flex items-center justify-between gap-3 py-1">
          <span className="min-w-0">
            <TitleText of={tour} messages={messages} />
          </span>
          <button
            type="button"
            aria-label={fill(text.showAgainNamed, { title: tour.title })}
            onClick={() => void show(tour)}
            className="min-h-8 shrink-0 cursor-pointer rounded px-2 font-medium text-glacier-700 hover:bg-rock-100"
          >
            {text.showAgain}
          </button>
        </li>
      ))}
    </ul>
  );
  if (isPage) {
    return (
      <div className="space-y-6 text-sm text-rock-700">
        <h1 ref={name} tabIndex={-1} className="text-2xl font-bold text-rock-900">
          {text.heading}
        </h1>
        {tours === null && <p role="alert">{messages.account.failed}</p>}
        {tours !== null && (left.length > 0 ? list : <p>{text.empty}</p>)}
      </div>
    );
  }
  if (left.length === 0) {
    return null;
  }
  return (
    <details className="text-sm text-rock-700">
      <summary ref={name} className="min-h-6 w-fit cursor-pointer py-1 hover:underline">
        {left.length === 1 ? text.countOne : fill(text.count, { count: left.length })}
      </summary>
      {list}
    </details>
  );
}

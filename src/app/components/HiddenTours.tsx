"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import type { HiddenTour } from "@/lib/tours/summary";
import { TitleText } from "./TitleText";
import { toggleMark, useMarks } from "./useMarks";

/** Where the header's menu leads to on the account page. */
const ANCHOR = "hidden";

/** The tours the visitor hides, each with a button to show it again. */
export function HiddenTours({
  tours,
  isSection = false,
  messages,
}: {
  /** Null when they couldn't be loaded. */
  tours: readonly HiddenTour[] | null;
  /** A section of the account page, also without any; otherwise folded up below the list, if there are any. */
  isSection?: boolean;
  messages: Messages;
}) {
  const router = useRouter();
  const marks = useMarks();
  const name = useRef<HTMLHeadingElement>(null);
  const text = messages.hidden;
  // One shown again goes at once, and is back if it couldn't be saved or is hidden anew.
  const [shownAgain, setShownAgain] = useState<ReadonlySet<number>>(new Set());
  const left = (tours ?? []).filter(({ id }) => !shownAgain.has(id) || marks.get(id) === "hidden");
  // The section comes after the page has loaded, so the browser didn't find it.
  useEffect(() => {
    if (isSection && window.location.hash === `#${ANCHOR}`) {
      name.current?.scrollIntoView();
    }
  }, [isSection]);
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
  if (isSection) {
    return (
      <section id={ANCHOR} aria-labelledby="hidden-heading" className="space-y-3 text-sm text-rock-700">
        <h2 ref={name} id="hidden-heading" tabIndex={-1} className="text-base font-semibold text-rock-900">
          {text.heading}
        </h2>
        {tours === null && <p role="alert">{messages.account.failed}</p>}
        {tours !== null && (left.length > 0 ? list : <p>{text.empty}</p>)}
      </section>
    );
  }
  if (left.length === 0) {
    return null;
  }
  return (
    <details className="text-sm text-rock-700">
      <summary ref={name} className="inline-block min-h-6 cursor-pointer py-1 hover:underline">
        {left.length === 1 ? text.countOne : fill(text.count, { count: left.length })}
      </summary>
      {list}
    </details>
  );
}

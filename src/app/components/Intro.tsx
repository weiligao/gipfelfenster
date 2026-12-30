"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Locale, Messages } from "@/lib/i18n";
import { hasChosenLanguage, preferredSiteLanguage } from "@/lib/i18n/browser-language";
import { localePath } from "@/lib/i18n/locale";

/** localStorage key: set to "seen" once the visitor has closed the intro. The privacy page names it. */
const INTRO_KEY = "intro";

function hasSeenIntro(): boolean {
  try {
    return localStorage.getItem(INTRO_KEY) !== null;
  } catch {
    // Storage blocked by the browser: it would open on every visit, so it doesn't open by itself.
    return true;
  }
}

function rememberIntro(): void {
  try {
    localStorage.setItem(INTRO_KEY, "seen");
  } catch {
    // Storage full: it may open again.
  }
}

/** Whether `LanguageSuggestion` offers the page in another language. */
function isOfferedElsewhere(locale: Locale): boolean {
  const preferred = preferredSiteLanguage(navigator.languages);
  return !hasChosenLanguage() && preferred !== null && preferred !== locale;
}

/**
 * How to use the site, in four steps: a dialog that opens by itself until it has been closed once, and a button that
 * opens it again. It doesn't open over a search someone shared, nor while the bar at the bottom offers the page in
 * another language.
 */
export function Intro({ messages }: { messages: Messages }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const text = messages.intro;

  function open() {
    dialog.current?.showModal();
    // Not the first link, which is at the end: a small screen would start scrolled down.
    heading.current?.focus();
  }

  useEffect(() => {
    if (!hasSeenIntro() && window.location.search === "" && !isOfferedElsewhere(messages.locale)) {
      open();
    }
  }, [messages.locale]);

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="mt-1 min-h-6 cursor-pointer font-medium text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
      >
        {text.open}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="intro-title"
        onClose={rememberIntro}
        // A click outside closes it too, where the browser knows the attribute.
        closedby="any"
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg border border-rock-200 bg-surface p-0 text-rock-700 shadow-lg backdrop:bg-night/60"
      >
        <div className="flex flex-col gap-5 p-6">
          <h2 ref={heading} id="intro-title" tabIndex={-1} className="text-xl font-semibold text-rock-900 outline-none">
            {text.title}
          </h2>
          <ol className="flex flex-col gap-4">
            {text.steps.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-rock-800">{step.title}</h3>
                  <p className="text-sm">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <Link
              href={localePath(messages.locale, "/berechnungen")}
              className="text-sm text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
            >
              {messages.footer.calculations}
            </Link>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="cursor-pointer rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
            >
              {text.start}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

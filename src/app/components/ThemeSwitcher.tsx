"use client";

import { useId, useSyncExternalStore } from "react";
import type { Messages } from "@/lib/i18n";
import { parseThemeChoice, THEME_STORAGE_KEY, type ThemeChoice } from "@/lib/theme";

const OPTIONS: ThemeChoice[] = ["system", "light", "dark"];

// The current choice lives on <html> (set before paint by the script in layout.tsx);
// listeners re-render the switcher when it changes.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getSnapshot = () => parseThemeChoice(document.documentElement.dataset.theme);
// The server can't know a stored choice; hydration starts from "system" and then
// switches to the real one without a mismatch.
const getServerSnapshot = (): ThemeChoice => "system";

function applyChoice(choice: ThemeChoice) {
  const root = document.documentElement;
  try {
    if (choice === "system") {
      delete root.dataset.theme;
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      root.dataset.theme = choice;
      localStorage.setItem(THEME_STORAGE_KEY, choice);
    }
  } catch {
    // Storage blocked: the choice still applies to this page view.
    if (choice !== "system") {
      root.dataset.theme = choice;
    }
  }
  listeners.forEach((listener) => listener());
}

/** Light, dark or automatic (device setting), as native radio buttons. The same as UtoTouren's. */
export function ThemeSwitcher({ text }: { text: Messages["theme"] }) {
  const choice = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const name = useId();
  return (
    <fieldset className="flex items-center gap-2">
      <legend className="sr-only">{text.legend}</legend>
      <span aria-hidden="true" className="text-rock-500">
        {text.legend}
      </span>
      <div className="inline-flex rounded-md border border-rock-300 bg-surface p-0.5">
        {OPTIONS.map((option) => (
          <label
            key={option}
            className="cursor-pointer rounded px-2 py-0.5 text-rock-700 has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-glacier-600"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={choice === option}
              onChange={() => applyChoice(option)}
              className="sr-only"
            />
            {text[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

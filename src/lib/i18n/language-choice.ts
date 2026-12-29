/** The `localStorage` key that says the visitor chose a language or closed the suggestion of another; the privacy page names it. */
const CHOICE_KEY = "language-chosen";

export function hasChosenLanguage(): boolean {
  try {
    return localStorage.getItem(CHOICE_KEY) !== null;
  } catch {
    // Storage blocked by the browser: a closed suggestion would come back on every page, so there is none.
    return true;
  }
}

export function rememberLanguageChoice(): void {
  try {
    localStorage.setItem(CHOICE_KEY, "1");
  } catch {
    // Storage blocked or full: nothing remembered.
  }
}

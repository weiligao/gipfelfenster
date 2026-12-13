/**
 * Colour theme choice: "system" follows the device setting; "light" and "dark" override
 * it. The override is stored in the browser only (localStorage) and applied as
 * data-theme on <html>, which sets the CSS color-scheme (src/app/globals.css).
 * The same as UtoTouren's.
 */
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

/** The stored override, or "system" for anything else (nothing stored, or junk). */
export function parseThemeChoice(value: string | null | undefined): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

/**
 * Runs in <head> before the page paints, so a stored override never flashes the other
 * theme first. Plain ES5, no dependencies; storage errors (e.g. blocked storage) leave
 * the system setting in place.
 */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t}}catch(e){}`;

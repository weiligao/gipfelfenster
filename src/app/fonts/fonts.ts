import localFont from "next/font/local";

// Designed for legibility at small sizes and for low-vision readers: suits a dense
// tour table read on a phone outdoors. The variable font's files here are
// Google Fonts' two subsets, kept so that a build downloads nothing. unicode-range
// is theirs too: the browser takes each character from the file that has it.
const atkinson = localFont({
  src: "./atkinson-hyperlegible-next-latin.woff2",
  variable: "--font-atkinson",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

// The metric-matched fallback ("Atkinson Fallback") is declared in globals.css to avoid
// layout shift on swap. It belongs to this second font, so that both files come first.
// No preload: umlauts and French accents are in the first file, and few pages have a
// letter such as "Ł".
const atkinsonExt = localFont({
  src: "./atkinson-hyperlegible-next-latin-ext.woff2",
  variable: "--font-atkinson-ext",
  weight: "200 800",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["Atkinson Fallback", "Arial", "sans-serif"],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

/** For <html>: makes both available as CSS variables (globals.css). */
export const FONT_VARIABLES = `${atkinson.variable} ${atkinsonExt.variable}`;

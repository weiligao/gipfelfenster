import type { Messages } from "./de";

/**
 * US English UI text. Same shape as the German dictionary (`Messages`), so a missing
 * string fails the type check. Not routed yet: the UI is German only for now.
 */
export const en: Messages = {
  intlLocale: "en-US",
  meta: {
    title: "Gipfelfenster",
    description:
      "Finds ski and snowshoe tours that fit your day: public transport, weather at elevation, avalanche danger.",
  },
  home: {
    heading: "Gipfelfenster",
    tagline: "Tours that fit your day.",
    comingSoon: "The tour search is under construction.",
  },
  disclaimer: {
    title: "Note",
    text: "Gipfelfenster makes suggestions, not safety assessments. Check the avalanche bulletin, weather and conditions yourself and decide on site.",
  },
};

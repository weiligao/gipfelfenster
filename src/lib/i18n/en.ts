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
      "Ski and snowshoe tours in Switzerland, filtered by grade, duration and ascent. You set the limits, Gipfelfenster finds the tour.",
  },
  common: {
    skipToContent: "Skip to content",
    opensInNewTab: "(opens in a new tab)",
    unknown: "unknown",
  },
  header: {
    tagline: "You set the limits, Gipfelfenster finds the tour.",
    homeLinkLabel: "Gipfelfenster, to the home page",
    backToHome: "Back to Gipfelfenster",
  },
  footer: {
    privacy: "Privacy",
    legal: "Legal notice",
    github: "GitHub",
    releaseNotes: "Release notes",
  },
  theme: {
    legend: "Appearance",
    system: "Auto",
    light: "Light",
    dark: "Dark",
  },
  disclaimer: {
    title: "Note",
    text: "Gipfelfenster makes suggestions, not safety assessments. Check the avalanche bulletin, weather and conditions yourself and decide on site.",
  },
  filters: {
    title: "Filters",
    activity: "Activity",
    activities: { skitouring: "Ski tour", snowshoeing: "Snowshoe tour" },
    grade: "Grade",
    duration: "Duration",
    durationInfo: "How the duration is calculated",
    durationNote: "Calculated with the {formula}, plus buffer, rounded up to the half hour.",
    formula: "Munter formula",
    ascent: "Ascent",
    rangeFrom: "{label} from",
    rangeTo: "{label} to",
    any: "any",
    atLeast: "from {value}",
    atMost: "up to {value}",
    between: "{min} – {max}",
    hoursUnit: "{value} h",
    metresUnit: "{value} m",
    percentUnit: "{value} %",
    buffer: "Buffer (%)",
    bufferInfo: "What is the buffer?",
    bufferNote: "Added to the calculated moving time, for breaks and transitions.",
    hideUnknown: "Hide tours with missing values",
    apply: "Apply",
    reset: "Reset filters",
  },
  results: {
    heading: "Tours",
    filterToggle: "Filters",
    activeCount: "({count} active)",
    shownLong: "Showing {shown} of {total} tours",
    shownShort: "{shown} / {total} tours",
    none: "No tour fits these filters.",
    catalogueAsOf: "Catalogue as of {date}",
    catalogueMissing: "The tour catalogue hasn't been imported yet.",
    showMore: "Show more",
    refine: "Showing {shown} of {total} tours. Narrow the search with the filters to see others.",
  },
  tour: {
    title: "Tour",
    grade: "Grade",
    duration: "Duration",
    ascent: "Ascent",
    descent: "Descent",
    highestPoint: "Highest point",
    routeType: "Type",
    routeTypes: { "round-trip": "Round trip", traverse: "Traverse" },
    stops: "Stop",
    expand: "Show details for {title}",
    collapse: "Hide details for {title}",
    onCamptocamp: "on Camptocamp",
  },
};

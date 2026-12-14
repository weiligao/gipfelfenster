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
      "Ski and snowshoe tours in Switzerland, filtered by grade, ascent and travel time by public transport. You set the limits, Gipfelfenster finds the tour.",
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
    text: "Gipfelfenster only makes suggestions, not safety assessments. Check the current conditions and decide for yourself.",
  },
  filters: {
    title: "Filters",
    activeCount: "{count} active",
    date: "Date",
    today: "Today",
    tomorrow: "Tomorrow",
    origin: "from {origin}",
    travel: "Travel time up to",
    travelAny: "any",
    travelInfo: "What counts as travel time?",
    travelNote:
      "Shortest journey arriving at the start by 12:00 plus shortest journey back from 12:00, by train, bus and cable car, from {origin}. Without delays.",
    advanced: "Advanced filters",
    remove: "Remove {label}",
    advancedCount: "{count} set",
    sort: "Sort by",
    sorts: { travel: "Travel time", name: "Name", ascent: "Ascent" },
    activity: "Activity",
    activities: { skitouring: "Ski tour", snowshoeing: "Snowshoe tour" },
    grade: "Grade",
    routeType: "Type",
    ascent: "Ascent",
    rangeFrom: "{label} from",
    rangeTo: "{label} to",
    any: "any",
    atLeast: "from {value}",
    atMost: "up to {value}",
    between: "{min} – {max}",
    hoursUnit: "{value} h",
    metresUnit: "{value} m",
    showUnknown: "Show tours with missing values",
    apply: "Apply",
    reset: "Reset",
  },
  results: {
    heading: "Tours",
    noTravel: "There are no connections for {date} yet. Tours are shown without travel time.",
    shownLong: "Showing {shown} of {total} tours",
    shownShort: "{shown} / {total} tours",
    none: "No tour fits these filters.",
    showMore: "Show more ({shown} of {total})",
    loading: "Loading…",
    loadError: "More tours could not be loaded. Please try again.",
  },
  tour: {
    title: "Tour",
    grade: "Grade",
    ascent: "Ascent",
    descent: "Descent",
    highestPoint: "Highest point",
    routeType: "Type",
    routeTypes: { "round-trip": "Round trip", traverse: "Traverse" },
    travel: "Travel time",
    firstArrival: "First arrival at the start",
    lastDeparture: "Last journey back",
    expand: "Show details for {title}",
    collapse: "Hide details for {title}",
    onCamptocamp: "on Camptocamp",
  },
};

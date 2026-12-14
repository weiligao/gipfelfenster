/**
 * Swiss Standard German UI text (de-CH: "ss", never "ß"). The source of truth for the
 * shape of every dictionary: `en.ts` must match `Messages`, so a missing string fails
 * the type check.
 */
export const de = {
  intlLocale: "de-CH",
  meta: {
    title: "Gipfelfenster",
    description:
      "Ski- und Schneeschuhtouren in der Schweiz, gefiltert nach Schwierigkeit, Aufstieg und Reisezeit mit dem ÖV. Du setzt die Grenzen, Gipfelfenster findet die Tour.",
  },
  common: {
    skipToContent: "Zum Inhalt springen",
    opensInNewTab: "(öffnet neuen Tab)",
    unknown: "unbekannt",
  },
  header: {
    tagline: "Du setzt die Grenzen, Gipfelfenster findet die Tour.",
    homeLinkLabel: "Gipfelfenster, zur Startseite",
    backToHome: "Zurück zu Gipfelfenster",
  },
  footer: {
    privacy: "Datenschutz",
    legal: "Impressum",
    github: "GitHub",
    releaseNotes: "Versionshinweise",
  },
  theme: {
    legend: "Darstellung",
    system: "Automatisch",
    light: "Hell",
    dark: "Dunkel",
  },
  disclaimer: {
    title: "Hinweis",
    text: "Gipfelfenster macht nur Vorschläge, keine Sicherheitsbeurteilung. Prüfe die aktuellen Verhältnisse und entscheide selbst.",
  },
  filters: {
    title: "Filter",
    activeCount: "{count} aktiv",
    date: "Datum",
    today: "Heute",
    tomorrow: "Morgen",
    origin: "ab {origin}",
    travel: "Reisezeit bis",
    travelAny: "beliebig",
    travelInfo: "Was zählt zur Reisezeit?",
    travelNote:
      "Kürzeste Hinfahrt mit Ankunft am Start bis 12:00 plus kürzeste Rückfahrt ab 12:00, mit Bahn, Bus und Seilbahn, ab {origin}. Ohne Verspätungen.",
    advanced: "Erweiterte Filter",
    remove: "{label} entfernen",
    advancedCount: "{count} gesetzt",
    sort: "Sortieren nach",
    sorts: { travel: "Reisezeit", name: "Name", ascent: "Aufstieg" },
    activity: "Aktivität",
    activities: { skitouring: "Skitour", snowshoeing: "Schneeschuhtour" },
    grade: "Schwierigkeit",
    routeType: "Art",
    ascent: "Aufstieg",
    rangeFrom: "{label} von",
    rangeTo: "{label} bis",
    any: "alle",
    atLeast: "ab {value}",
    atMost: "bis {value}",
    between: "{min} – {max}",
    hoursUnit: "{value} h",
    metresUnit: "{value} m",
    showUnknown: "Touren ohne Angabe anzeigen",
    apply: "Anwenden",
    reset: "Zurücksetzen",
  },
  results: {
    heading: "Touren",
    noTravel: "Für den {date} gibt es noch keine Verbindungen. Die Touren werden ohne Reisezeit angezeigt.",
    shownLong: "{shown} von {total} Touren angezeigt",
    shownShort: "{shown} / {total} Touren",
    none: "Keine Tour passt zu diesen Filtern.",
    showMore: "Mehr anzeigen ({shown} von {total})",
    loading: "Lädt…",
    loadError: "Weitere Touren konnten nicht geladen werden. Bitte versuche es nochmals.",
  },
  tour: {
    title: "Tour",
    grade: "Schwierigkeit",
    ascent: "Aufstieg",
    descent: "Abstieg",
    highestPoint: "Höchster Punkt",
    routeType: "Art",
    routeTypes: { "round-trip": "Rundtour", traverse: "Überschreitung" },
    travel: "Reisezeit",
    outbound: "Kürzeste Hinfahrt",
    return: "Kürzeste Rückfahrt",
    journey: "{from} {departure} → {to} {arrival} ({duration})",
    firstArrival: "Erste Ankunft am Start",
    lastDeparture: "Letzte Rückfahrt",
    expand: "Details zu {title} anzeigen",
    collapse: "Details zu {title} ausblenden",
    onCamptocamp: "auf Camptocamp",
  },
};

export type Messages = typeof de;

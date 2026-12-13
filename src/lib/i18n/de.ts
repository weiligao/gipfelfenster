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
      "Findet Ski- und Schneeschuhtouren, die zu deinem Tag passen: Anreise mit dem ÖV, Wetter in der Höhe, Lawinengefahr.",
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
    text: "Gipfelfenster macht Vorschläge, keine Sicherheitsbeurteilung. Prüfe Lawinenbulletin, Wetter und Verhältnisse selbst und entscheide vor Ort.",
  },
  filters: {
    title: "Filter",
    activity: "Aktivität",
    activities: { skitouring: "Skitour", snowshoeing: "Schneeschuhtour" },
    grade: "Schwierigkeit",
    duration: "Dauer",
    durationInfo: "So wird die Dauer berechnet",
    durationNote: "Berechnet mit der {formula}, plus Puffer, aufgerundet auf die halbe Stunde.",
    formula: "Munter-Formel",
    ascent: "Aufstieg",
    rangeFrom: "{label} von",
    rangeTo: "{label} bis",
    any: "alle",
    atLeast: "ab {value}",
    atMost: "bis {value}",
    between: "{min} – {max}",
    hoursUnit: "{value} h",
    metresUnit: "{value} m",
    percentUnit: "{value} %",
    buffer: "Puffer (%)",
    bufferInfo: "Was ist der Puffer?",
    bufferNote: "Zuschlag auf die berechnete Gehzeit, für Pausen und Umstellen.",
    hideUnknown: "Touren ohne Angabe ausblenden",
    apply: "Anwenden",
    reset: "Filter zurücksetzen",
  },
  results: {
    countOne: "1 Tour",
    countMany: "{count} Touren",
    none: "Keine Tour passt zu diesen Filtern.",
    catalogueAsOf: "Katalog vom {date}",
    catalogueMissing: "Der Tourenkatalog ist noch nicht importiert.",
    page: "Seite {page} von {pages}",
    pages: "Seiten",
    previous: "Vorherige Seite",
    next: "Nächste Seite",
  },
  tour: {
    title: "Tour",
    grade: "Schwierigkeit",
    duration: "Dauer",
    ascent: "Aufstieg",
    descent: "Abstieg",
    highestPoint: "Höchster Punkt",
    routeType: "Art",
    routeTypes: { "round-trip": "Rundtour", traverse: "Überschreitung" },
    stops: "Haltestelle",
    details: "Details",
    detailsFor: "zu {title}",
    onCamptocamp: "auf Camptocamp",
  },
};

export type Messages = typeof de;

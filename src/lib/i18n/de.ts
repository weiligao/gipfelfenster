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
  home: {
    heading: "Gipfelfenster",
    tagline: "Touren, die zu deinem Tag passen.",
    comingSoon: "Die Tourensuche ist im Aufbau.",
  },
  disclaimer: {
    title: "Hinweis",
    text: "Gipfelfenster macht Vorschläge, keine Sicherheitsbeurteilung. Prüfe Lawinenbulletin, Wetter und Verhältnisse selbst und entscheide vor Ort.",
  },
};

export type Messages = typeof de;

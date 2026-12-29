/**
 * The websites of lift companies that neither OpenStreetMap nor the timetable has, by the company's number at the
 * Federal Office of Transport (`TransportunternehmenOeV.csv` of `ch.bav.haltestellen-oev`). Kept by hand, for the
 * companies with the most lifts on tours; the links run checks them like the others.
 */
export const LIFT_COMPANY_WEBSITES: Readonly<Record<string, string>> = {
  /** Sportbahnen Braunwald */
  "406": "https://sportbahnen-braunwald.ch/",
  /** Aletsch Bahnen */
  "596": "https://www.aletscharena.ch/",
  /** Toggenburg Bergbahnen */
  "1005": "https://www.chaeserrugg.ch/",
  /** Engadin St. Moritz Mountains */
  "1029": "https://www.mountains.ch/",
  /** Bergbahnen Chur-Dreibündenstein */
  "1035": "https://www.churbergbahnen.ch/",
  /** Diavolezza Lagalb */
  "1036": "https://www.corvatsch-diavolezza.ch/",
  /** Weisse Arena Bergbahnen */
  "1037": "https://www.laax.com/",
  /** Corvatsch */
  "1099": "https://www.corvatsch-diavolezza.ch/",
  /** Bergbahnen Scuol */
  "1120": "https://www.bergbahnen-scuol.ch/",
  /** Lauchernalp Bergbahnen */
  "1220": "https://www.lauchernalp.ch/",
  /** Andermatt-Sedrun Sport */
  "1250": "https://www.andermatt-sedrun-disentis.ch/",
  /** Pizolbahnen */
  "1252": "https://pizol.com/",
};

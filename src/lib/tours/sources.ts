/**
 * The sources tours come from, with the name and license every value from them carries.
 * Source-independent code reads them here; `src/lib/sources/<source>/` uses them too.
 */
export const TOUR_SOURCES = {
  camptocamp: {
    name: "Camptocamp",
    license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
  },
} as const;

export type TourSource = keyof typeof TOUR_SOURCES;

/** The forecast's source: MeteoSwiss's models ICON-CH1 and ICON-CH2, from its open data. */
export const WEATHER_SOURCE = {
  name: "MeteoSwiss (ICON-CH1/CH2)",
  url: "https://opendatadocs.meteoswiss.ch/e-forecast-data/e2-e3-numerical-weather-forecasting-model",
  license: { name: "CC BY 4.0", url: "https://opendatadocs.meteoswiss.ch/general/terms-of-use" },
} as const;

/** The avalanche bulletin's source: SLF, the WSL Institute for Snow and Avalanche Research. */
export const AVALANCHE_SOURCE = {
  name: "SLF",
  url: "https://www.slf.ch/de/lawinenbulletin-und-schneesituation/",
  license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
} as const;

/** The sources of measured snow depth: SLF's and MeteoSwiss's measuring stations. */
export const MEASURED_SNOW_SOURCES = {
  slf: {
    name: "SLF",
    url: "https://www.slf.ch/de/lawinenbulletin-und-schneesituation/messwerte/",
    license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  },
  meteoswiss: {
    name: "MeteoSwiss",
    url: "https://www.meteoschweiz.admin.ch/service-und-publikationen/applikationen/messwerte-und-messnetze.html",
    license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  },
} as const;

/** The source of recent reports: Camptocamp outings, under another license than its routes. */
export const REPORT_SOURCE = {
  name: "Camptocamp",
  license: { name: "CC BY-NC-ND 3.0", url: "https://creativecommons.org/licenses/by-nc-nd/3.0/" },
} as const;

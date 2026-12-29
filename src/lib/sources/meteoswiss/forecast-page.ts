import type { Locale } from "../../i18n";

/**
 * MeteoSwiss's local forecast pages, addressed by locality and postcode
 * (meteoschweiz.admin.ch/lokalprognose/andermatt/6490.html) or, for a summit, pass or hut, by
 * name alone (…/lokalprognose/six-madun.html). The name is spelled lower case, umlauts as
 * ae/oe/ue, other accents dropped, everything else as hyphens, also at the end (Lana (Evolène)
 * is "lana-evolene-"). MeteoSwiss names a few places its own way (Sils/Segl Maria is
 * "sils-maria"), so the import checks each page before linking it.
 */
/** "andermatt/6490" for Andermatt, 6490. */
export function forecastPlace(name: string, postcode: string): string {
  return `${slug(name)}/${postcode}`;
}

/** "six-madun" for the point of interest Six Madun. */
export function pointPlace(name: string): string {
  return slug(name);
}

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-");
}

const PAGES: Record<Locale, string> = {
  de: "https://www.meteoschweiz.admin.ch/lokalprognose/",
  fr: "https://www.meteosuisse.admin.ch/previsions-locales/",
  it: "https://www.meteosvizzera.admin.ch/previsioni-locali/",
  en: "https://www.meteoswiss.admin.ch/local-forecasts/",
};

/** The local forecast page of `place` (from `forecastPlace`), in the page's language. */
export function forecastPageUrl(place: string, language: Locale): string {
  return `${PAGES[language]}${place}.html`;
}

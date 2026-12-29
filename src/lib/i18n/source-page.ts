import type { Locale } from ".";
import { SAC_PAGES } from "../tours/sac";
import { SWISSTOPO_MAP } from "../tours/sources";

type Translation = Exclude<Locale, "de">;

/** The SAC's own words for its route portal and the activities there: a German word answers 404 in French and English. */
const SAC: Record<Translation, { pages: string; skitouren: string; schneeschuhtouren: string }> = {
  fr: {
    pages: "https://www.sac-cas.ch/fr/cabanes-et-courses/portail-des-courses-du-cas/",
    skitouren: "randonnee-a-ski",
    schneeschuhtouren: "randonnee-en-raquettes",
  },
  it: {
    pages: "https://www.sac-cas.ch/it/capanne-e-escursioni/portale-escursionistico-del-cas/",
    skitouren: "scialpinismo",
    schneeschuhtouren: "escursioni-con-le-racchette",
  },
  en: {
    pages: "https://www.sac-cas.ch/en/huts-and-tours/sac-route-portal/",
    skitouren: "ski-touring",
    schneeschuhtouren: "snowshoeing",
  },
};

/** "9172/skitouren/4775", or only a target or hut, "2147000247". */
const SAC_PAGE = /^(\d+\/?)(?:(skitouren|schneeschuhtouren)(\/\d+\/?))?$/;

const SCHWEIZMOBIL = "https://schweizmobil.ch/";
/** SchweizMobil translates the rest of the address itself. */
const SCHWEIZMOBIL_ROUTE = /^de\/([a-z]+\/route-.+)$/;

/**
 * A source's page in the visitor's language. The database holds the German address of the SAC's and SchweizMobil's pages
 * and of swisstopo's map; every other address stays as it is.
 */
export function sourcePage(url: string, locale: Locale): string {
  if (locale === "de") {
    return url;
  }
  if (url.startsWith(SAC_PAGES)) {
    const [, target, activity, route] = SAC_PAGE.exec(url.slice(SAC_PAGES.length)) ?? [];
    if (target === undefined) {
      return url;
    }
    const { pages, ...words } = SAC[locale];
    return pages + target + (activity ? words[activity as keyof typeof words] + route : "");
  }
  if (url.startsWith(SCHWEIZMOBIL)) {
    return SCHWEIZMOBIL + url.slice(SCHWEIZMOBIL.length).replace(SCHWEIZMOBIL_ROUTE, `${locale}/$1`);
  }
  return url.startsWith(`${SWISSTOPO_MAP}?lang=de`) ? url.replace("lang=de", `lang=${locale}`) : url;
}

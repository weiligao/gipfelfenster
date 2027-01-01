/**
 * The sources tours come from, with the name and license every value from them carries, the site a
 * tour links to, and whether the source states the highest point or it is read from the line.
 * A tour that several have shows the values of the first one here: the official sources, then Camptocamp, and last the
 * via ferratas of swisstopo, which describes none.
 * Source-independent code reads them here; `src/lib/sources/<source>/` uses them too.
 */
export const TOUR_SOURCES = {
  swisstopo: {
    name: "swisstopo / SAC",
    site: "SAC",
    license: {
      name: "Open use. Must provide the source.",
      url: "https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices",
    },
    highestPoint: "calculated",
  },
  mountainbikeland: {
    name: "Mountainbikeland Schweiz (ASTRA)",
    site: "SchweizMobil",
    license: {
      name: "Open use. Must provide the source.",
      url: "https://opendata.swiss/en/terms-of-use#terms_by",
    },
    highestPoint: "calculated",
  },
  wanderland: {
    name: "Wanderland Schweiz (ASTRA)",
    site: "SchweizMobil",
    license: {
      name: "Open use. Must provide the source.",
      url: "https://opendata.swiss/en/terms-of-use#terms_by",
    },
    highestPoint: "calculated",
  },
  snowshoe_trails: {
    name: "Schneeschuhwandern Schweiz (ASTRA)",
    site: "SchweizMobil",
    license: {
      name: "Open use. Must provide the source.",
      url: "https://opendata.swiss/en/terms-of-use#terms_by",
    },
    highestPoint: "stated",
  },
  winter_trails: {
    name: "Winterwandern Schweiz (ASTRA)",
    site: "SchweizMobil",
    license: {
      name: "Open use. Must provide the source.",
      url: "https://opendata.swiss/en/terms-of-use#terms_by",
    },
    highestPoint: "stated",
  },
  camptocamp: {
    name: "Camptocamp",
    site: "Camptocamp",
    license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
    highestPoint: "stated",
  },
  via_ferratas: {
    name: "swisstopo (swissTLM3D)",
    site: "map.geo.admin.ch",
    license: {
      name: "Open use. Must provide the source.",
      url: "https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices",
    },
    highestPoint: "calculated",
  },
  cross_country_trails: {
    name: "SchweizMobil",
    site: "SchweizMobil",
    license: { name: "Open use. Must provide the source.", url: "https://schweizmobil.info/de/geodaten" },
    highestPoint: "calculated",
  },
  veloland: {
    name: "Veloland Schweiz (ASTRA)",
    site: "SchweizMobil",
    license: {
      name: "Open use. Must provide the source.",
      url: "https://opendata.swiss/en/terms-of-use#terms_by",
    },
    highestPoint: "calculated",
  },
} as const;

export type TourSource = keyof typeof TOUR_SOURCES;

/** The federal map viewer: the page of a via ferrata, and of a signposted trail in snow that SchweizMobil has none for. */
export const SWISSTOPO_MAP = "https://map.geo.admin.ch/#/map";

/** Whether a tour's page is only a map, without a description. */
export const isMapOnly = (url: string): boolean => url.startsWith(SWISSTOPO_MAP);

/** The site a tour's page is on. */
export const siteOf = ({ source, url }: { source: TourSource; url: string }): string =>
  isMapOnly(url) ? "map.geo.admin.ch" : TOUR_SOURCES[source].site;

/** The forecast's source: MeteoSwiss's models ICON-CH1 and ICON-CH2, from its open data. */
export const WEATHER_SOURCE = {
  name: "MeteoSwiss (ICON-CH1/CH2)",
  url: "https://opendatadocs.meteoswiss.ch/e-forecast-data/e2-e3-numerical-weather-forecasting-model",
  license: { name: "CC BY 4.0", url: "https://opendatadocs.meteoswiss.ch/general/terms-of-use" },
} as const;

/** The roads and paths behind the walks between stops and tours (src/lib/walks). */
export const WALK_SOURCE = {
  name: TOUR_SOURCES.via_ferratas.name,
  url: "https://www.swisstopo.admin.ch/en/landscape-model-swisstlm3d",
  license: TOUR_SOURCES.via_ferratas.license,
};

/** The source of stops and travel times: the timetable (GTFS) of the open data platform for Swiss public transport. */
export const TRAVEL_SOURCE = {
  name: "opentransportdata.swiss",
  url: "https://opentransportdata.swiss",
  license: { name: "Terms of use. Must provide the source.", url: "https://opentransportdata.swiss/en/terms-of-use/" },
} as const;

/** The equations behind sunrise and sunset (src/lib/sun.ts). */
export const SUN_SOURCE = {
  name: "NOAA",
  url: "https://gml.noaa.gov/grad/solcalc/",
  license: { name: "Public domain", url: "https://www.weather.gov/disclaimer" },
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

/** The source of closed hiking trails, mountain bike and cycling routes. */
export const CLOSURE_SOURCE = {
  name: "ASTRA, Kantone, Schweizer Wanderwege",
  url: "https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/b440815a-07e5-48db-959d-cb2ca4458f3a",
  license: {
    name: "Open use. Must provide the source.",
    url: "https://opendata.swiss/en/terms-of-use#terms_by",
  },
} as const;

/** The source of the days with firing in the danger zones of the army's ranges. */
export const FIRING_SOURCE = {
  name: "Schweizer Armee",
  url: "https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/49b2cd7e-8513-4c8f-b3e6-ca8cd922b1cc",
  license: {
    name: "Open use. Must provide the source.",
    url: "https://opendata.swiss/en/terms-of-use#terms_by",
  },
} as const;

/** The source of the cantons' wildlife rest zones and the federal game reserves. */
export const WILDLIFE_SOURCE = {
  name: "BAFU und Kantone",
  url: "https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/4a0c8bc7-89d1-484e-a34a-454a31267c41",
  license: {
    name: "Free under fair use. Must provide the source.",
    url: "https://www.geo.admin.ch/de/allgemeine-nutzungsbedingungen-bgdi",
  },
} as const;

/** Where a via ferrata has its grade from, if its source gives none: the link is to the one graded there. */
export const FERRATA_GRADE_SOURCE = {
  name: "OpenStreetMap",
  license: { name: "ODbL 1.0", url: "https://opendatacommons.org/licenses/odbl/1-0/" },
} as const;

/** Where the styles of cross-country trails come from; the link is to the trail's page on SchweizMobil, which has them too. */
export const SKI_STYLE_SOURCE = {
  name: "Schweiz Tourismus (MySwitzerland)",
  license: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
} as const;

/** Where the websites of huts, inns, lifts and cross-country centers come from. */
export const PLACE_LINK_SOURCES = {
  openstreetmap: {
    name: "OpenStreetMap",
    url: "https://www.openstreetmap.org/copyright",
    license: { name: "ODbL 1.0", url: "https://opendatacommons.org/licenses/odbl/1-0/" },
  },
  camptocamp: {
    name: TOUR_SOURCES.camptocamp.name,
    url: "https://www.camptocamp.org/waypoints",
    license: TOUR_SOURCES.camptocamp.license,
  },
  sac: {
    name: TOUR_SOURCES.swisstopo.name,
    url: "https://data.geo.admin.ch/browser/index.html#/collections/ch.swisstopo.unterkuenfte-winter",
    license: TOUR_SOURCES.swisstopo.license,
  },
  timetable: TRAVEL_SOURCE,
  "by-hand": {
    name: "Gipfelfenster",
    url: "https://github.com/weiligao/gipfelfenster/blob/main/src/lib/places/lift-companies.ts",
    license: { name: "MIT", url: "https://github.com/weiligao/gipfelfenster/blob/main/LICENSE" },
  },
  centers: {
    name: "Gipfelfenster",
    url: "https://github.com/weiligao/gipfelfenster/blob/main/src/lib/places/ski-centers.ts",
    license: { name: "MIT", url: "https://github.com/weiligao/gipfelfenster/blob/main/LICENSE" },
  },
} as const;

/** The source of recent reports: Camptocamp outings, under another license than its routes. */
export const REPORT_SOURCE = {
  name: "Camptocamp",
  license: { name: "CC BY-NC-ND 3.0", url: "https://creativecommons.org/licenses/by-nc-nd/3.0/" },
} as const;

/**
 * The sources tours come from, with the name and licence every value from them carries.
 * Source-independent code reads them here; `src/lib/sources/<source>/` uses them too.
 */
export const TOUR_SOURCES = {
  camptocamp: {
    name: "Camptocamp",
    licence: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
  },
} as const;

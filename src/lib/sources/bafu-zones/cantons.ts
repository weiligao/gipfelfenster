/**
 * The cantons (and Liechtenstein) whose rest zones may be used publicly by their terms on geodienste.ch, or by St. Gallen's
 * own (December 2026). Nidwalden and Obwalden ask for permission, and Vaud's norm 8401 forbids passing its data on.
 * The reserves are the federal government's, in every canton.
 */
export const USED_CANTONS: readonly string[] = [
  "AR",
  "BE",
  "BL",
  "FL",
  "FR",
  "GL",
  "GR",
  "LU",
  "SG",
  "SO",
  "SZ",
  "TI",
  "UR",
  "VS",
  "ZG",
];

/** The cantons whose rest zones aren't used: those above, and those that provide none. */
export const MISSING_CANTONS = ["AG", "AI", "BS", "GE", "JU", "NE", "NW", "OW", "SH", "TG", "VD", "ZH"] as const;

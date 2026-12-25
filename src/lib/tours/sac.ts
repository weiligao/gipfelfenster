/** The SAC's route portal, which swisstopo's ski and snowshoe routes link to. */

/** The page of every route starts with this, then "<target>/skitouren/<route>" or "…/schneeschuhtouren/…". */
export const SAC_PAGES = "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/";
/** The SAC numbers its huts from here, other targets below: 246 of the targets in December 2026. */
const FIRST_HUT = 2_147_000_000;

/** The number of the target a page is about; every route to the same target has it. Null for other pages. */
export function sacTarget(url: string): number | null {
  return url.startsWith(SAC_PAGES) ? Number.parseInt(url.slice(SAC_PAGES.length), 10) : null;
}

export const isSacHut = (target: number) => target >= FIRST_HUT;

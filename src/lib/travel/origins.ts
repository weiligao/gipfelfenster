/**
 * Where the public site's travel times start: Zürich HB, a neutral point. The nightly run
 * computes them from every hub (`hubs.ts`), which must include these; user-chosen home
 * stations come later, joined at the hubs (docs/ARCHITECTURE.md, "Scaling to many origins").
 */
import type { TravelStop } from "./stop";

const ZURICH_HB: TravelStop = { id: "8503000", name: "Zürich HB" };

export const ORIGINS: readonly [TravelStop, ...TravelStop[]] = [ZURICH_HB];

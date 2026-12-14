/**
 * Where travel times are computed from. The public site starts at Zürich HB, a neutral
 * point; user-chosen home stations come later through hub stations (docs/ARCHITECTURE.md, "Scaling to many origins").
 * Every travel function takes the origin as a parameter, so adding one needs no other change.
 */
import type { TravelStop } from "./stop";

const ZURICH_HB: TravelStop = { id: "8503000", name: "Zürich HB" };

export const ORIGINS: readonly [TravelStop, ...TravelStop[]] = [ZURICH_HB];

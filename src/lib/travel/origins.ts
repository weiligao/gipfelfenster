/**
 * Where travel times are computed from. The public site starts at Zürich HB, a neutral
 * point; user-chosen home stations come later through hub stations (docs/ARCHITECTURE.md, "Scaling to many origins").
 * Every travel function takes the origin as a parameter, so adding one needs no other change.
 */
import type { LinkStop } from "./sbb-link";

const ZURICH_HB: LinkStop = { id: "8503000", name: "Zürich HB" };

export const ORIGINS: readonly [LinkStop, ...LinkStop[]] = [ZURICH_HB];

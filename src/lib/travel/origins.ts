/**
 * Where travel times are computed from. The public site starts at Zürich HB, a neutral
 * point; user-chosen home stations come later as more entries (or computed on demand).
 * Every travel function takes the origin as a parameter, so adding one needs no other change.
 * A user's own home station is personal data: never add one here.
 */
import type { LinkStop } from "./sbb-link";

const ZURICH_HB: LinkStop = { id: "8503000", name: "Zürich HB" };

export const ORIGINS: readonly LinkStop[] = [ZURICH_HB];

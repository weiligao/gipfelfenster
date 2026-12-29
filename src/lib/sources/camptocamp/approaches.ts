import type { RouteMapping } from "./route";
import type { ImportedLeg } from "../../tours/imported";

/** Tours for which a crag's approach is the way to where they start. */
const CLIMBS: readonly ImportedLeg["activity"][] = ["rock_climbing", "ice_climbing", "mountaineering", "via_ferrata"];

/**
 * The mapped tours; each climb at a crag whose approach is an entry of its own on Camptocamp links to it. The others
 * keep the link to the crag's page, where they have one (`mapRoute`).
 */
export function toursWithApproaches(mappings: readonly RouteMapping[]): ImportedLeg[] {
  // One per crag: in December 2026 none had two.
  const byCrag = new Map(
    mappings.flatMap((mapping) =>
      mapping.ok || !mapping.approach ? [] : mapping.approach.crags.map((crag) => [crag, mapping.approach?.url]),
    ),
  );
  const approachOf = ({ activity, points }: ImportedLeg) =>
    CLIMBS.includes(activity) ? points.map(({ externalId }) => byCrag.get(externalId)).find(Boolean) : undefined;
  return mappings.flatMap((mapping) =>
    mapping.ok
      ? mapping.tours.map((tour) => ({ ...tour, approachUrl: approachOf(tour) ?? tour.approachUrl ?? null }))
      : [],
  );
}

import { CRAG_PAGES } from "./crag";
import type { CamptocampTourActivity } from "./record";
import type { ExclusionReason, RouteMapping } from "./route";
import { hasTransport, MAX_STOP_DISTANCE_M, type ImportedLeg } from "../../tours/imported";
import type { TourActivity } from "../../tours/tour";

/** The coverage report: what became of the stored routes, and what their tours lack. */

export interface Coverage {
  /** Routes looked at (stored and not withdrawn). */
  routes: number;
  /** Routes that became a tour. */
  usable: number;
  /** Tours per activity; an activity without tours is left out. */
  tours: Partial<Record<TourActivity, number>>;
  /** Routes left out. */
  excluded: Partial<Record<ExclusionReason, number>>;
  /** Usable routes that lack something; one can count more than once. */
  lacking: Partial<Record<Lack, number>>;
  /** Climbs that got their start, or the link to their approach, from their crag's page. */
  fromCrag: { starts: number; links: number };
}

type Lack = "start" | "end" | "stop";

/** `tours`: those of the mappings, with their approaches (`toursWithApproaches`). */
export function coverageOf(
  mappings: readonly RouteMapping[],
  tours: readonly ImportedLeg[],
  hasStop: (externalId: string) => boolean,
): Coverage {
  const linked = tours.filter(({ approachUrl }) => approachUrl?.startsWith(CRAG_PAGES));
  const coverage: Coverage = {
    routes: mappings.length,
    usable: 0,
    tours: {},
    excluded: {},
    lacking: {},
    fromCrag: {
      starts: mappings.filter((mapping) => mapping.ok && mapping.startFromCrag).length,
      links: new Set(linked.map(({ record }) => record.externalId)).size,
    },
  };
  const lacks = (lack: Lack) => {
    coverage.lacking[lack] = (coverage.lacking[lack] ?? 0) + 1;
  };
  for (const mapping of mappings) {
    if (!mapping.ok) {
      coverage.excluded[mapping.reason] = (coverage.excluded[mapping.reason] ?? 0) + 1;
      continue;
    }
    coverage.usable++;
    for (const { activity } of mapping.tours) {
      coverage.tours[activity] = (coverage.tours[activity] ?? 0) + 1;
    }
    // The tours of a route differ only in activity and grade.
    const [tour] = mapping.tours;
    if (!tour) {
      continue;
    }
    if (tour.accessPoints.length === 0) {
      lacks("start");
    } else if (tour.routeType === "traverse" && tour.accessPoints.length < 2) {
      lacks("end");
    } else if (!hasTransport(tour, hasStop)) {
      lacks("stop");
    }
  }
  return coverage;
}

const REASONS: Record<ExclusionReason, string> = {
  invalid: "Record doesn't have the expected shape",
  "no-tour-activity": "None of the imported activities (e.g. only paragliding)",
  "access-walk": "Only the walk to a crag («Accès pédestre»)",
};

const LACKS: Record<Lack, string> = {
  start: "Start not known",
  end: "Traverse with one known end",
  stop: `No stop within ${MAX_STOP_DISTANCE_M / 1000} km of the start (a traverse: of both ends)`,
};

const ACTIVITY_NAMES: Record<CamptocampTourActivity, string> = {
  skitouring: "Ski tours",
  snowshoeing: "Snowshoe tours",
  hiking: "Hikes",
  via_ferrata: "Via ferrata tours",
  mountaineering: "High alpine tours",
  rock_climbing: "Climbing",
  ice_climbing: "Ice climbing",
  mountain_biking: "Mountain bike tours",
};

/** The coverage report as Markdown, for the GitHub Actions job summary. */
export function coverageMarkdown(coverage: Coverage): string {
  const percent = coverage.routes > 0 ? Math.round((coverage.usable / coverage.routes) * 100) : 0;
  const rows = <Key extends string>(names: Record<Key, string>, counts: Partial<Record<Key, number>>) =>
    (Object.keys(names) as Key[]).filter((key) => counts[key]).map((key) => `| ${names[key]} | ${counts[key]} |`);
  return [
    `**${coverage.usable} of ${coverage.routes} routes usable** (${percent} %).`,
    "",
    "| Tour type | Tours |",
    "|---|---|",
    ...(Object.keys(ACTIVITY_NAMES) as CamptocampTourActivity[]).map(
      (activity) => `| ${ACTIVITY_NAMES[activity]} | ${coverage.tours[activity] ?? 0} |`,
    ),
    "",
    "| Imported, but | Routes |",
    "|---|---|",
    ...rows(LACKS, coverage.lacking),
    "",
    `From the page of their crag, ${coverage.fromCrag.starts} climbs got a start and ${coverage.fromCrag.links} a link to the approach.`,
    "",
    "| Left out | Routes |",
    "|---|---|",
    ...rows(REASONS, coverage.excluded),
    "",
  ].join("\n");
}

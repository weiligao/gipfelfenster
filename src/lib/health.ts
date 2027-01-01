/**
 * How fresh the data written by the background jobs is: the age of each `meta` row against
 * how often its job runs. Each limit allows one missed run plus a few hours for a slow one,
 * so `/api/health` fails a day after a job stops, not after the first hiccup.
 */
export const MAX_AGE_HOURS = {
  /** Weekly, Mondays (`import-camptocamp.yml`). */
  tours: 8 * 24,
  /** Monthly (`import-mountainbikeland.yml`). */
  mountainbikeland: 32 * 24,
  /** Monthly (`import-wanderland.yml`). */
  wanderland: 32 * 24,
  /** Monthly (`import-snowshoe-trails.yml`). */
  snowshoe_trails: 32 * 24,
  /** Monthly (`import-winter-trails.yml`). */
  winter_trails: 32 * 24,
  /** Monthly (`import-schweizmobil-loipen.yml`). */
  cross_country_trails: 32 * 24,
  /** Monthly (`import-veloland.yml`). */
  veloland: 32 * 24,
  /** Monthly (`import-swisstopo.yml`). */
  swisstopo: 32 * 24,
  /** Monthly (`import-via-ferratas.yml`). */
  via_ferratas: 32 * 24,
  /** Monthly (`huts-abroad.yml`). */
  huts_abroad: 32 * 24,
  /** Nightly (`travel-times.yml`). */
  travel: 36,
  /** Four times a day (`weather.yml`). */
  weather: 15,
  /** Twice a day, 15 hours apart at most (`avalanche.yml`). */
  avalanche: 26,
  /** Twice a day, with the avalanche bulletin (`avalanche.yml`). */
  snow: 26,
  /** Twice a day (`reports.yml`). */
  reports: 26,
  /** Daily (`closures.yml`). */
  closures: 52,
  firing: 52,
  /** Weekly, Tuesdays (`wildlife.yml`). */
  wildlife: 8 * 24,
  /** Weekly, Tuesdays (`links.yml`). */
  links: 8 * 24,
} as const;

type DataName = keyof typeof MAX_AGE_HOURS;

interface DataFreshness {
  name: DataName;
  /** Whole hours since the job last wrote it; null when it never has. */
  ageHours: number | null;
  maxAgeHours: number;
  ok: boolean;
}

export interface DataHealth {
  ok: boolean;
  data: DataFreshness[];
}

const HOUR_MS = 3_600_000;

/** @param updated when each `meta` row was last written, by key */
export function dataHealth(updated: ReadonlyMap<string, Date>, now: Date): DataHealth {
  const data = (Object.keys(MAX_AGE_HOURS) as DataName[]).map((name): DataFreshness => {
    const maxAgeHours = MAX_AGE_HOURS[name];
    const at = updated.get(name);
    if (!at) {
      return { name, ageHours: null, maxAgeHours, ok: false };
    }
    const ageHours = Math.floor((now.getTime() - at.getTime()) / HOUR_MS);
    return { name, ageHours, maxAgeHours, ok: ageHours < maxAgeHours };
  });
  return { ok: data.every((entry) => entry.ok), data };
}

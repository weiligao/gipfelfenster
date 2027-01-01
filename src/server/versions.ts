import "server-only";
import type { AvalancheMeta } from "./avalanche/store";
import type { ClosuresMeta } from "./closures/store";
import type { Db } from "./db/query";
import { meta } from "./db/schema";
import type { FiringMeta } from "./firing/store";
import type { LinksMeta } from "./places/store";
import type { ReportsMeta } from "./reports/store";
import type { SnowMeta } from "./snow/store";
import type { TravelMeta } from "./travel/store";
import { WALKS_KEY, type WalksMeta } from "./walks/store";
import type { WeatherMeta } from "./weather/store";
import type { WildlifeMeta } from "./wildlife/store";

/** The live version of each kind of data: the search's cache keys. Null before a job's first run. */
export interface Versions {
  /** When each source's tours were last imported (ISO), joined: any import changes it, and a run of the walks, which choose the stops. */
  tours: string | null;
  travel: TravelMeta | null;
  weather: WeatherMeta | null;
  avalanche: AvalancheMeta | null;
  snow: SnowMeta | null;
  reports: ReportsMeta | null;
  closures: ClosuresMeta | null;
  firing: FiringMeta | null;
  wildlife: WildlifeMeta | null;
  links: LinksMeta | null;
  walks: WalksMeta | null;
}

/** Every live version, from one read of `meta` (a few small rows). */
export async function liveVersions(db: Db): Promise<Versions> {
  const rows = await db.select().from(meta);
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const value = <T>(key: string) => (byKey.get(key)?.value as T | undefined) ?? null;
  const walks = byKey.get(WALKS_KEY);
  return {
    tours:
      [
        "tours",
        WALKS_KEY,
        "mountainbikeland",
        "wanderland",
        "snowshoe_trails",
        "winter_trails",
        "cross_country_trails",
        "veloland",
        "swisstopo",
        "via_ferratas",
      ]
        .flatMap((key) => byKey.get(key)?.updatedAt.toISOString() ?? [])
        .join("|") || null,
    travel: value<TravelMeta>("travel"),
    weather: value<WeatherMeta>("weather"),
    avalanche: value<AvalancheMeta>("avalanche"),
    snow: value<SnowMeta>("snow"),
    reports: value<ReportsMeta>("reports"),
    closures: value<ClosuresMeta>("closures"),
    firing: value<FiringMeta>("firing"),
    wildlife: value<WildlifeMeta>("wildlife"),
    links: value<LinksMeta>("links"),
    walks: walks
      ? { inputs: (walks.value as Pick<WalksMeta, "inputs">).inputs, computedAt: walks.updatedAt.toISOString() }
      : null,
  };
}

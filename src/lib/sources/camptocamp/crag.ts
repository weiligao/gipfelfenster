import { z } from "zod";
import { webMercatorToLonLat } from "../../geo";
import type { ImportedPlace } from "../../tours/imported";
import { pointSchema } from "./point";

/** What a crag's own page tells about the way to it (`trimCrag`), for climbs that name no start. */
interface Crag {
  /** The page, if it describes the way. */
  approachUrl: string | null;
  /** Its access point; null without one, and with several, as nothing tells which is a climb's. */
  start: ImportedPlace | null;
}

/** By document ID. */
export type Crags = ReadonlyMap<string, Crag>;

export const NO_CRAGS: Crags = new Map();

/** The start of every link to a crag's page. */
export const CRAG_PAGES = "https://www.camptocamp.org/waypoints/";

/** A record as `trimCrag` stores it. */
const cragSchema = z.object({
  document_id: z.number().int(),
  access_lang: z.string().nullable(),
  access_points: z.array(
    z.object({
      document_id: z.number().int(),
      elevation: z.number().nullish(),
      geometry: z.object({ geom: pointSchema.nullish() }).nullish(),
      locales: z.array(z.object({ title: z.string() })),
    }),
  ),
});

/** The stored crags; a record of another shape is left out, so its climbs stay as they are without it. */
export function readCrags(payloads: readonly unknown[]): Crags {
  return new Map(
    payloads.flatMap((payload): [string, Crag][] => {
      const { data } = cragSchema.safeParse(payload);
      if (!data) {
        return [];
      }
      const id = String(data.document_id);
      const [only, ...others] = data.access_points;
      const geom = only?.geometry?.geom;
      const start = geom && {
        externalId: String(only.document_id),
        name: only.locales[0]?.title.trim() ?? "",
        elevationM: only.elevation ?? null,
        position: webMercatorToLonLat(geom.coordinates),
      };
      return [
        [
          id,
          {
            approachUrl: data.access_lang === null ? null : `${CRAG_PAGES}${id}/${data.access_lang}`,
            start: start && others.length === 0 ? start : null,
          },
        ],
      ];
    }),
  );
}

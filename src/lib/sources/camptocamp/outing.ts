import { z } from "zod";
import { CONDITION_RATINGS, type StoredReport } from "../../reports/recent";
import type { TourActivity } from "../../tours/tour";

/**
 * Camptocamp outings (`GET https://api.camptocamp.org/outings?…` and `/outings/<id>`): the
 * reports of people who did a route. Outings are CC BY-NC-ND, so only stated values are kept,
 * to show and link; never the author, the text or the pictures.
 */

const TOUR_ACTIVITIES: readonly TourActivity[] = ["skitouring", "snowshoeing"];

const listSchema = z.object({
  total: z.number(),
  documents: z.array(z.object({ document_id: z.number().int() })),
});

/** One page of a listing: the outings' IDs and how many there are in all. */
export function parseOutingList(body: unknown): { total: number; ids: number[] } {
  const page = listSchema.parse(body);
  return { total: page.total, ids: page.documents.map((outing) => outing.document_id) };
}

const outingSchema = z.object({
  document_id: z.number().int(),
  activities: z.array(z.string()),
  date_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  condition_rating: z.enum(CONDITION_RATINGS).nullish(),
  elevation_up_snow: z.number().int().nullish(),
  associations: z.object({ routes: z.array(z.object({ document_id: z.number().int() })) }),
});

function outingUrl(id: number): string {
  return `https://www.camptocamp.org/outings/${id}`;
}

/** An outing as a report, or null when it doesn't have the expected shape or no winter activity. */
export function parseOuting(body: unknown): StoredReport | null {
  const parsed = outingSchema.safeParse(body);
  if (!parsed.success) {
    return null;
  }
  const outing = parsed.data;
  const activities = TOUR_ACTIVITIES.filter((activity) => outing.activities.includes(activity));
  if (activities.length === 0) {
    return null;
  }
  return {
    id: outing.document_id,
    url: outingUrl(outing.document_id),
    date: outing.date_end,
    rating: outing.condition_rating ?? null,
    snowFromM: outing.elevation_up_snow ?? null,
    routeIds: outing.associations.routes.map((route) => route.document_id),
    activities,
  };
}

import { z } from "zod";
import { CONDITION_RATINGS, type StoredReport } from "../../reports/recent";
import { tourActivitiesOf } from "./route";

/**
 * Camptocamp outings (`GET https://api.camptocamp.org/outings?…` and `/outings/<id>`): the
 * reports of people who did a route. Outings are CC BY-NC-ND, so only stated values are kept,
 * to show and link; never the author, the text or the pictures.
 */

const listSchema = z.object({
  total: z.number(),
  documents: z.array(z.object({ document_id: z.number().int() })),
});

/** One page of a listing: the outings' IDs and how many there are in all. */
export function parseOutingList(body: unknown): { total: number; ids: number[] } {
  const page = listSchema.parse(body);
  return { total: page.total, ids: page.documents.map((outing) => outing.document_id) };
}

/** What an outing states in a listing too. */
const listedSchema = z.object({
  document_id: z.number().int(),
  activities: z.array(z.string()),
  date_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  condition_rating: z.enum(CONDITION_RATINGS).nullish(),
});

const outingSchema = listedSchema.extend({
  elevation_up_snow: z.number().int().nullish(),
  associations: z.object({ routes: z.array(z.object({ document_id: z.number().int() })) }),
});

function outingUrl(id: number): string {
  return `https://www.camptocamp.org/outings/${id}`;
}

/**
 * The outings of a listing of one route's, as its reports; the snow line isn't in a listing. Those of
 * another shape or without an imported activity are left out.
 */
export function parseRouteOutings(body: unknown, routeId: number): StoredReport[] {
  const { documents } = z.object({ documents: z.array(z.unknown()) }).parse(body);
  return documents.flatMap((document) => {
    const parsed = listedSchema.safeParse(document);
    const activities = parsed.success ? tourActivitiesOf(parsed.data.activities) : [];
    if (!parsed.success || activities.length === 0) {
      return [];
    }
    const { document_id: id, date_end: date, condition_rating: rating } = parsed.data;
    return [{ id, url: outingUrl(id), date, rating: rating ?? null, snowFromM: null, routeIds: [routeId], activities }];
  });
}

/** An outing as a report, or null when it doesn't have the expected shape or no imported activity. */
export function parseOuting(body: unknown): StoredReport | null {
  const parsed = outingSchema.safeParse(body);
  if (!parsed.success) {
    return null;
  }
  const outing = parsed.data;
  const activities = tourActivitiesOf(outing.activities);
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

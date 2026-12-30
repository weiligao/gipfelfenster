import { markRoute } from "@/server/mark-route";

/**
 * PUT, DELETE /api/favorites/:id
 *
 * Marks a tour as a favorite of the signed-in account, which no longer hides it then, or removes the mark.
 *
 * @success 200 - { ok: true }
 * @error 401 - Not signed in
 * @error 403 - Not sent from this site
 * @error 404 - No such tour; for DELETE only when it is no ID
 * @error 409 - PUT: the account already has as many as MAX_MARKS allows
 * @error 429 - Rate limit exceeded
 */
export const { PUT, DELETE } = markRoute("favorites");

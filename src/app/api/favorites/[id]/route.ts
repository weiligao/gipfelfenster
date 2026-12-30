import { tourIdFrom } from "@/lib/favorites";
import { guardAuthRequest, json } from "@/server/auth/http";
import { getSessionUser } from "@/server/auth/session";
import { addFavorite, removeFavorite } from "@/server/favorites";

interface Params {
  params: Promise<{ id: string }>;
}

/** The signed-in account and the tour's ID, or the response to send instead. */
async function prepare(request: Request, params: Params["params"]) {
  const blocked = await guardAuthRequest(request, "favorites");
  if (blocked) {
    return { response: blocked };
  }
  const userId = await getSessionUser(request);
  if (!userId) {
    return { response: json({ error: "Not signed in" }, 401) };
  }
  const tourId = tourIdFrom((await params).id);
  return tourId === null ? { response: json({ error: "not_found" }, 404) } : { userId, tourId };
}

/**
 * PUT /api/favorites/:id
 *
 * Marks a tour as a favorite of the signed-in account.
 *
 * @success 200 - { ok: true }
 * @error 401 - Not signed in
 * @error 403 - Not sent from this site
 * @error 404 - No such tour
 * @error 409 - The account already has MAX_FAVORITES favorites
 * @error 429 - Rate limit exceeded
 */
export async function PUT(request: Request, { params }: Params) {
  const prepared = await prepare(request, params);
  if ("response" in prepared) {
    return prepared.response;
  }
  const result = await addFavorite(prepared.userId, prepared.tourId);
  return result === "added" ? json({ ok: true }) : json({ error: result }, result === "too_many" ? 409 : 404);
}

/**
 * DELETE /api/favorites/:id
 *
 * Removes a tour from the signed-in account's favorites, whether it still exists or not.
 *
 * @success 200 - { ok: true }
 * @error 401 - Not signed in
 * @error 403 - Not sent from this site
 * @error 404 - Not an ID
 * @error 429 - Rate limit exceeded
 */
export async function DELETE(request: Request, { params }: Params) {
  const prepared = await prepare(request, params);
  if ("response" in prepared) {
    return prepared.response;
  }
  await removeFavorite(prepared.userId, prepared.tourId);
  return json({ ok: true });
}

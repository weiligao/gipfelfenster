import "server-only";
import { tourIdFrom, type Mark } from "@/lib/favorites";
import { guardAuthRequest, json } from "@/server/auth/http";
import { getSessionUser } from "@/server/auth/session";
import { addMark, removeMark } from "@/server/favorites";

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

/** The handlers that mark a tour, and remove the mark whether the tour still exists or not. */
export function markRoute(mark: Mark) {
  return {
    async PUT(request: Request, { params }: Params) {
      const prepared = await prepare(request, params);
      if ("response" in prepared) {
        return prepared.response;
      }
      const result = await addMark(mark, prepared.userId, prepared.tourId);
      return result === "added" ? json({ ok: true }) : json({ error: result }, result === "too_many" ? 409 : 404);
    },
    async DELETE(request: Request, { params }: Params) {
      const prepared = await prepare(request, params);
      if ("response" in prepared) {
        return prepared.response;
      }
      await removeMark(mark, prepared.userId, prepared.tourId);
      return json({ ok: true });
    },
  };
}

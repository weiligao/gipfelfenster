import { NextResponse, type NextRequest } from "next/server";
import { tourIdFrom } from "@/lib/favorites";
import { safeNextPath } from "@/lib/next-path";
import { encodeFlow, GOOGLE_COOKIE, GOOGLE_COOKIE_MAX_AGE_SECONDS, startGoogle } from "@/server/auth/google";
import { clearCookie, limitAuthRequest } from "@/server/auth/http";

/**
 * GET /api/auth/google?next=/path&favorite=1
 *
 * Sends the browser to Google to sign in (or to link Google to the signed-in account).
 * `favorite` is the tour whose star led to signing in. A plain link, so no Origin check; the rate limit applies.
 *
 * @success 307 - To accounts.google.com
 * @error 429 - Rate limit exceeded
 */
export async function GET(request: NextRequest) {
  const blocked = await limitAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  const params = request.nextUrl.searchParams;
  const { url, flow } = startGoogle(request, safeNextPath(params.get("next")), tourIdFrom(params.get("favorite")));
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  clearCookie(response, GOOGLE_COOKIE);
  response.cookies.set({
    name: GOOGLE_COOKIE,
    value: encodeFlow(flow),
    httpOnly: true,
    secure: true,
    // Lax, not Strict: the callback is a navigation coming back from Google.
    sameSite: "lax",
    path: "/",
    maxAge: GOOGLE_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}

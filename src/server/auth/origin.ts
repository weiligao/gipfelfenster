import "server-only";

/** The site's origin as the request sees it, e.g. https://gipfelfenster.vercel.app. */
export function siteOrigin(request: Request): string {
  return new URL(request.url).origin;
}

/**
 * True when a state-changing request comes from this site's own pages. Browsers send
 * `Origin` with every POST and DELETE, so a missing header means it isn't a page of
 * ours. Together with the SameSite=Lax session cookie this blocks cross-site requests.
 */
export function isSameOrigin(request: Request): boolean {
  return request.headers.get("origin") === siteOrigin(request);
}

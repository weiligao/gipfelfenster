/** Stands in for the site's origin when resolving a path; any other origin means another site. */
const BASE = "https://site.invalid";

/**
 * Where to go after signing in: a path on this site from a `?next=` parameter, or the
 * fallback. The value is resolved the way browsers and the server resolve it (the URL
 * parser drops tabs and newlines, turns `\` into `/`, and reads `//host` as another
 * site), and anything that would leave the site gives the fallback. The result is the
 * resolved path, so what is checked is exactly what is followed.
 */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value?.startsWith("/")) {
    return fallback;
  }
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  return url.origin === BASE ? `${url.pathname}${url.search}${url.hash}` : fallback;
}

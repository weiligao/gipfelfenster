import "server-only";
import type { LinkState } from "@/lib/places/links";

/**
 * Whether the pages that sources link to still exist: each is opened once a week, by the links run only (GitHub
 * Actions), a few sites at a time and one page after another on the same site.
 */

const TIMEOUT_MS = 15_000;
const PAUSE_MS = 1000;
const SITES_AT_ONCE = 8;
const USER_AGENT = "Gipfelfenster link check (+https://github.com/weiligao/gipfelfenster)";

export interface CheckedLink {
  state: LinkState;
  /** The address to link to: with https where the site has it. */
  url: string;
  /** What the site answered, for the job's summary. */
  answer: string;
}

export interface CheckOptions {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** No such domain, or its server is set up for another one: browsers warn instead of opening the page. */
const GONE = new Set(["ENOTFOUND", "ERR_TLS_CERT_ALTNAME_INVALID"]);

/** The domain a site registered: "cas-moleson.ch" of "www.cas-moleson.ch". */
const siteOf = (url: string) => new URL(url).hostname.split(".").slice(-2).join(".");

async function open(url: string, fetchFn: typeof fetch): Promise<CheckedLink> {
  try {
    const response = await fetchFn(url, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) {
      return { state: "gone", url, answer: String(response.status) };
    }
    if (!response.ok) {
      // Some sites refuse every program (403), and a failing server is most likely back next week.
      return { state: "unclear", url, answer: String(response.status) };
    }
    // An expired domain often leads to a site that sells it.
    return siteOf(response.url || url) === siteOf(url)
      ? { state: "works", url, answer: "200" }
      : { state: "moved", url, answer: response.url };
  } catch (err) {
    const { cause } = err as { cause?: { code?: string } };
    const answer = cause?.code ?? (err instanceof Error ? err.name : String(err));
    return { state: GONE.has(answer) ? "gone" : "unclear", url, answer };
  }
}

async function check(url: string, fetchFn: typeof fetch): Promise<CheckedLink> {
  if (url.startsWith("http:")) {
    const secure = await open(url.replace(/^http:/, "https:"), fetchFn);
    if (secure.state === "works") {
      return secure;
    }
  }
  return open(url, fetchFn);
}

export async function checkLinks(
  urls: Iterable<string>,
  { fetch: fetchFn = fetch, sleep = wait }: CheckOptions = {},
): Promise<Map<string, CheckedLink>> {
  const sites = [...Map.groupBy(new Set(urls), siteOf).values()];
  const checked = new Map<string, CheckedLink>();
  const worker = async () => {
    for (let site = sites.pop(); site; site = sites.pop()) {
      for (const [i, url] of site.entries()) {
        if (i > 0) {
          await sleep(PAUSE_MS);
        }
        checked.set(url, await check(url, fetchFn));
      }
    }
  };
  await Promise.all(Array.from({ length: SITES_AT_ONCE }, worker));
  return checked;
}

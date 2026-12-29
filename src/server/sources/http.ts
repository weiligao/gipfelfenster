import "server-only";

/**
 * GET for the pipelines' clients (GitHub Actions only): a failed request is tried once more
 * after a pause; 404 answers null, so a file a source lists but doesn't serve is skipped.
 */

const TIMEOUT_MS = 60_000;
const RETRY_AFTER_MS = 30_000;

export interface GetOptions {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  userAgent: string;
  /** With names in lower case. */
  headers?: Record<string, string>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function getWithRetry(
  url: string,
  { fetch: fetchFn = fetch, sleep = wait, userAgent, headers = {} }: GetOptions,
): Promise<Response | null> {
  let failure: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (attempt > 1) {
      await sleep(RETRY_AFTER_MS);
    }
    try {
      const response = await fetchFn(url, {
        headers: { ...headers, "user-agent": userAgent },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) {
        return response;
      }
      if (response.status === 404) {
        return null;
      }
      failure = new Error(`${new URL(url).host} answered ${response.status} for ${url}`);
    } catch (err) {
      failure = err;
    }
  }
  throw failure;
}

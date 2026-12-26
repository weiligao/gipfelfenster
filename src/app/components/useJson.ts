import { useEffect, useState } from "react";

interface Answer<T> {
  /** The URL it answers. */
  url: string;
  /** Null when the request failed. */
  data: T | null;
}

/**
 * Fetches `url` whenever it changes. The last answer stays until the next one is here, so what is
 * on the map doesn't vanish while a filter changes; its `url` tells which request it belongs to.
 */
export function useJson<T>(url: string | null): Answer<T> | null {
  const [answer, setAnswer] = useState<Answer<T> | null>(null);
  useEffect(() => {
    if (url === null) {
      return undefined;
    }
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`GET ${url}: ${response.status}`);
        }
        setAnswer({ url, data: (await response.json()) as T });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAnswer({ url, data: null });
        }
      });
    return () => controller.abort();
  }, [url]);
  return answer;
}

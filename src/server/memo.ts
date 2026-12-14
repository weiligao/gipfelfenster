import "server-only";

/**
 * Values kept in this function instance's memory, by key. Vercel's Fluid compute serves
 * many requests from one instance, so a warm instance answers from here without reading
 * Next's data cache, which is billed per read. Callers asking for the same key while it
 * loads share one load; a failed load isn't kept, so the next caller tries again.
 */
export interface Memo<V> {
  get(key: string, load: () => Promise<V>): Promise<V>;
  /** Drops every entry whose key fails `keep`. */
  retain(keep: (key: string) => boolean): void;
}

export function createMemo<V>(): Memo<V> {
  const entries = new Map<string, Promise<V>>();
  return {
    get(key, load) {
      const known = entries.get(key);
      if (known) {
        return known;
      }
      const loading = load();
      entries.set(key, loading);
      loading.catch(() => {
        if (entries.get(key) === loading) {
          entries.delete(key);
        }
      });
      return loading;
    },
    retain(keep) {
      for (const key of entries.keys()) {
        if (!keep(key)) {
          entries.delete(key);
        }
      }
    },
  };
}

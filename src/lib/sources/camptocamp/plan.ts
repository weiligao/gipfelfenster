/**
 * Decides which routes the import fetches, by comparing the versions in Camptocamp's
 * route list with the stored ones. No watermark is kept: whatever a failed run missed
 * still differs on the next run.
 */

export interface StoredVersion {
  version: number;
  withdrawn: boolean;
}

export interface FetchPlan {
  /** New routes, routes with a higher version, and withdrawn routes that are listed again. */
  fetch: number[];
  /** Stored routes that are no longer listed. */
  withdraw: number[];
}

/**
 * @param listed route ID → version, from the source's list
 * @param stored route ID → stored version
 * @param full fetch every listed route (a monthly run, to catch edits to linked waypoints,
 *   which don't change the route's version)
 */
export function planFetch(
  listed: ReadonlyMap<number, number>,
  stored: ReadonlyMap<number, StoredVersion>,
  full: boolean,
): FetchPlan {
  const fetch: number[] = [];
  for (const [id, version] of listed) {
    const known = stored.get(id);
    if (full || !known || known.withdrawn || known.version < version) {
      fetch.push(id);
    }
  }
  const withdraw: number[] = [];
  for (const [id, known] of stored) {
    if (!known.withdrawn && !listed.has(id)) {
      withdraw.push(id);
    }
  }
  return { fetch, withdraw };
}

"use client";

import { useEffect, useSyncExternalStore } from "react";
import { accountLoaded, reloadAccount, useAccount } from "./useAccount";

// One store for the page: every star and the map's markers read the same favorites. Loaded from
// /api/favorites once the account is known to be signed in.
interface State {
  /** Null until they are loaded. */
  ids: ReadonlySet<number> | null;
  /** Why the last star clicked didn't change anything. */
  problem: "failed" | "full" | null;
}

const EMPTY: State = { ids: null, problem: null };
let state = EMPTY;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

function load(): Promise<void> {
  loading ??= fetch("/api/favorites", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`GET /api/favorites: ${res.status}`);
      }
      set({ ids: new Set(((await res.json()) as { favorites: number[] }).favorites) });
    })
    .catch(() => {
      // The next star clicked tries again.
      loading = null;
    });
  return loading;
}

function withFavorite(id: number, isFavorite: boolean): ReadonlySet<number> {
  const ids = new Set(state.ids);
  if (isFavorite) {
    ids.add(id);
  } else {
    ids.delete(id);
  }
  return ids;
}

/** Saves a favorite in the account; the answer's status, or 0 without one. */
export async function putFavorite(id: number, isFavorite = true): Promise<number> {
  const res = await fetch(`/api/favorites/${id}`, { method: isFavorite ? "PUT" : "DELETE" }).catch(() => null);
  return res?.status ?? 0;
}

/** Marks the tour or removes the mark, saved in the account; signed out, it calls `signIn` instead. */
export async function toggleFavorite(id: number, signIn: () => void): Promise<void> {
  set({ problem: null });
  // A click can come before either is loaded.
  if ((await accountLoaded()).status !== "signedIn") {
    signIn();
    return;
  }
  await load();
  if (!state.ids) {
    set({ problem: "failed" });
    return;
  }
  const isFavorite = !state.ids.has(id);
  set({ ids: withFavorite(id, isFavorite) });
  const status = await putFavorite(id, isFavorite);
  if (status === 200) {
    return;
  }
  set({ ids: withFavorite(id, !isFavorite) });
  if (status === 401) {
    // The session ended: signed out elsewhere, or the account was deleted.
    await reloadAccount();
    signIn();
  } else {
    set({ problem: status === 409 ? "full" : "failed" });
  }
}

export function closeProblem(): void {
  set({ problem: null });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const NONE: ReadonlySet<number> = new Set();

/** The signed-in visitor's favorites, by tour ID; none while they load. */
export function useFavorites(): ReadonlySet<number> {
  const { status } = useAccount();
  const { ids } = useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
  useEffect(() => {
    if (status === "signedIn") {
      void load();
    }
  }, [status]);
  return (status === "signedIn" ? ids : null) ?? NONE;
}

export function useFavoriteProblem(): State["problem"] {
  return useSyncExternalStore(
    subscribe,
    () => state.problem,
    () => null,
  );
}

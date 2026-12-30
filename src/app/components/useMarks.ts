"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Mark } from "@/lib/favorites";
import { accountLoaded, reloadAccount, useAccount } from "./useAccount";

// One store for the page: every star, the map's markers and the list read the same marks. Loaded from
// /api/favorites once the account is known to be signed in.
interface State {
  /** The tours marked, by their ID; null until they are loaded. */
  marks: ReadonlyMap<number, Mark> | null;
  notice: Notice | null;
}

/** What the last click did or why it changed nothing. */
type Notice =
  | { kind: "failed" | "full"; mark: Mark }
  /** `before` is the mark that hiding it replaced. */
  | { kind: "hidden"; tour: MarkedTour; before: Mark | null }
  /** Gone from the favorites page. */
  | { kind: "removed"; tour: MarkedTour };

export interface MarkedTour {
  id: number;
  title: string;
}

const EMPTY: State = { marks: null, notice: null };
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
      const { favorites, hidden } = (await res.json()) as Record<Mark, number[]>;
      set({
        marks: new Map([
          ...hidden.map((id): [number, Mark] => [id, "hidden"]),
          ...favorites.map((id): [number, Mark] => [id, "favorites"]),
        ]),
      });
    })
    .catch(() => {
      // The next click tries again.
      loading = null;
    });
  return loading;
}

function apply(id: number, mark: Mark | null) {
  const marks = new Map(state.marks);
  if (mark) {
    marks.set(id, mark);
  } else {
    marks.delete(id);
  }
  set({ marks });
}

let lastSent: Promise<unknown> = Promise.resolve();

/**
 * After the answer to the change before: a tour starred and hidden at once would get both marks, as the server reads
 * the marks before it saves one.
 */
function send(method: "PUT" | "DELETE", mark: Mark, id: number): Promise<number> {
  const sent = lastSent.then(async () => {
    const res = await fetch(`/api/${mark}/${id}`, { method }).catch(() => null);
    return res?.status ?? 0;
  });
  lastSent = sent;
  return sent;
}

/** Saves a favorite in the account; the answer's status, or 0 without one. */
export const putFavorite = (id: number): Promise<number> => send("PUT", "favorites", id);

/** Gives the tour this mark instead of the one it has, or none. True once it is saved. */
async function change(id: number, mark: Mark | null, signIn: () => void): Promise<boolean> {
  const before = state.marks?.get(id) ?? null;
  const changed = mark ?? before;
  if (changed === null) {
    return true;
  }
  apply(id, mark);
  // The server takes the other mark away itself.
  const status = await send(mark ? "PUT" : "DELETE", changed, id);
  if (status === 200) {
    return true;
  }
  apply(id, before);
  if (status === 401) {
    // The session ended: signed out elsewhere, or the account was deleted.
    await reloadAccount();
    signIn();
  } else {
    set({ notice: { kind: status === 409 ? "full" : "failed", mark: changed } });
  }
  return false;
}

/**
 * Gives the tour the mark or takes it away, saved in the account; signed out, it calls `signIn` instead. True once it
 * is saved.
 */
export async function toggleMark(mark: Mark, tour: MarkedTour, signIn: () => void): Promise<boolean> {
  set({ notice: null });
  // A click can come before either is loaded.
  if ((await accountLoaded()).status !== "signedIn") {
    signIn();
    return false;
  }
  await load();
  if (!state.marks) {
    set({ notice: { kind: "failed", mark } });
    return false;
  }
  const before = state.marks.get(tour.id) ?? null;
  const next = before === mark ? null : mark;
  const isSaved = await change(tour.id, next, signIn);
  if (isSaved && next === "hidden") {
    set({ notice: { kind: "hidden", tour, before } });
  }
  return isSaved;
}

/** Takes a favorite away and, as its card goes with it, says so. True once it is saved. */
export async function removeFavorite(tour: MarkedTour, signIn: () => void): Promise<boolean> {
  const isSaved = await toggleMark("favorites", tour, signIn);
  if (isSaved) {
    set({ notice: { kind: "removed", tour } });
  }
  return isSaved;
}

/** Gives a tour just hidden, or removed from the favorites page, the mark it had before. */
export async function undoNotice(signIn: () => void): Promise<void> {
  const { notice } = state;
  if (notice?.kind !== "hidden" && notice?.kind !== "removed") {
    return;
  }
  set({ notice: null });
  await change(notice.tour.id, notice.kind === "removed" ? "favorites" : notice.before, signIn);
}

export function closeNotice(): void {
  set({ notice: null });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const NONE: ReadonlyMap<number, Mark> = new Map();

/** The signed-in visitor's marks, by tour ID; none while they load. */
export function useMarks(): ReadonlyMap<number, Mark> {
  const { status } = useAccount();
  const { marks } = useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
  useEffect(() => {
    if (status === "signedIn") {
      void load();
    }
  }, [status]);
  return (status === "signedIn" ? marks : null) ?? NONE;
}

export function useNotice(): Notice | null {
  return useSyncExternalStore(
    subscribe,
    () => state.notice,
    () => null,
  );
}

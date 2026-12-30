"use client";

import { useSyncExternalStore } from "react";

/** One of the account's passkeys, as the account page lists it. */
interface AccountPasskey {
  id: string;
  created: number;
}

export type AccountState =
  { status: "loading" } | { status: "signedOut" } | { status: "signedIn"; passkeys: AccountPasskey[]; google: boolean };

type AccountResponse = { signedIn: false } | { signedIn: true; passkeys: AccountPasskey[]; google: boolean };

// One store for the page: the header link and the account page read the same state.
// Loaded from /api/account on first use; `reloadAccount` fetches it again after a change.
const LOADING: AccountState = { status: "loading" };
let state: AccountState = LOADING;
let request: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: AccountState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Fetch the account state again, e.g. after signing in or removing a passkey. */
export function reloadAccount(): Promise<void> {
  request = fetch("/api/account", { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<AccountResponse>) : Promise.reject(new Error(String(res.status)))))
    .then((body) =>
      set(
        body.signedIn ? { status: "signedIn", passkeys: body.passkeys, google: body.google } : { status: "signedOut" },
      ),
    )
    // Unreachable: treat as signed out, so the page still offers to sign in.
    .catch(() => set({ status: "signedOut" }));
  return request;
}

/** The account's state once it is known. */
export async function accountLoaded(): Promise<AccountState> {
  await (request ?? reloadAccount());
  return state;
}

const succeeds = async (path: string, method: "POST" | "DELETE") =>
  (await fetch(path, { method }).catch(() => null))?.ok ?? false;

/** Both tell whether it worked; the page has to be loaded anew after. */
export const signOut = () => succeeds("/api/auth/logout", "POST");
export const deleteAccount = () => succeeds("/api/account", "DELETE");

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!request) {
    void reloadAccount();
  }
  return () => listeners.delete(listener);
}

/** Whether this browser is signed in, and the account's sign-in methods. */
export function useAccount(): AccountState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => LOADING,
  );
}

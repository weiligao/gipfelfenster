import "server-only";
import { decodeIdToken, generateCodeVerifier, generateState, Google } from "arctic";
import { tourIdFrom } from "@/lib/favorites";
import { siteOrigin } from "./origin";
import { createUser, findUserByGoogle, googleHash, linkGoogle, newId } from "./users";

/**
 * Sign-in with Google (OpenID Connect, authorization code with PKCE). Only the `openid`
 * scope is requested, so Google tells us nothing but a stable account ID (`sub`), and
 * that is stored only as a keyed hash. The state, PKCE verifier, where to return to and
 * the tour to mark are kept in a short-lived cookie between the redirect and the callback.
 */

export const GOOGLE_COOKIE = "__Host-google";
export const GOOGLE_COOKIE_MAX_AGE_SECONDS = 10 * 60;

/** What the browser keeps between the redirect to Google and the callback. */
export interface GoogleFlow {
  state: string;
  verifier: string;
  next: string;
  /** The tour whose star led to signing in, to mark it afterwards. */
  favorite: number | null;
}

function client(request: Request): Google {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set");
  }
  return new Google(id, secret, `${siteOrigin(request)}/api/auth/google/callback`);
}

/** The URL to send the browser to, and the flow to keep in the cookie. */
export function startGoogle(request: Request, next: string, favorite: number | null): { url: URL; flow: GoogleFlow } {
  const flow = { state: generateState(), verifier: generateCodeVerifier(), next, favorite };
  return { url: client(request).createAuthorizationURL(flow.state, flow.verifier, ["openid"]), flow };
}

export const encodeFlow = (flow: GoogleFlow) => Buffer.from(JSON.stringify(flow)).toString("base64url");

export function decodeFlow(value: string | undefined): GoogleFlow | null {
  if (!value) {
    return null;
  }
  try {
    const flow = JSON.parse(Buffer.from(value, "base64url").toString()) as Partial<GoogleFlow>;
    return typeof flow.state === "string" && typeof flow.verifier === "string" && typeof flow.next === "string"
      ? {
          state: flow.state,
          verifier: flow.verifier,
          next: flow.next,
          favorite: tourIdFrom(String(flow.favorite)),
        }
      : null;
  } catch {
    return null;
  }
}

/**
 * Google's account ID for an authorization code. The ID token comes straight from
 * Google's token endpoint over TLS, so it needs no signature check (OpenID Connect
 * Core 3.1.3.7).
 */
export async function googleSub(request: Request, code: string, verifier: string): Promise<string | null> {
  const tokens = await client(request).validateAuthorizationCode(code, verifier);
  const claims = decodeIdToken(tokens.idToken()) as { sub?: unknown };
  return typeof claims.sub === "string" && claims.sub ? claims.sub : null;
}

export type GoogleResult = { userId: string } | { error: "in_use" };

/**
 * Sign in with a Google account, creating an account the first time. Signed in
 * already, it links the Google account instead; one linked to a different account is
 * refused rather than merging the two.
 */
export async function signInWithGoogle(sub: string, signedInUser: string | null): Promise<GoogleResult> {
  const hash = googleHash(sub);
  const owner = await findUserByGoogle(hash);
  if (signedInUser) {
    if (owner && owner !== signedInUser) {
      return { error: "in_use" };
    }
    if (!owner) {
      await linkGoogle(signedInUser, hash);
    }
    return { userId: signedInUser };
  }
  if (owner) {
    return { userId: owner };
  }
  const userId = newId();
  await createUser(userId);
  await linkGoogle(userId, hash);
  return { userId };
}

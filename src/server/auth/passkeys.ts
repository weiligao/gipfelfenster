import "server-only";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { siteOrigin } from "./origin";
import {
  addPasskey,
  createUser,
  db,
  findUserByPasskey,
  getPasskey,
  getPasskeys,
  newId,
  updatePasskeyCounter,
  userExists,
} from "./users";

/**
 * Passkeys (WebAuthn). Sign-in uses discoverable credentials: the browser offers the
 * passkeys it has for this site, so there's no username to type. Each ceremony gets a
 * one-time challenge, kept in Redis for 5 minutes under a random ID that the browser
 * holds in a short-lived cookie.
 */

/**
 * Holding the device is enough: the device may ask for a PIN, fingerprint or face
 * ("preferred"), but a passkey on one that can't still signs in. An account holds only
 * favorites, so losing the device costs little; require verification if accounts ever
 * hold more, such as personal data.
 */
const REQUIRE_USER_VERIFICATION = false;

export const CHALLENGE_COOKIE = "__Host-webauthn";
const CHALLENGE_TTL_SECONDS = 5 * 60;
const challengeKey = (id: string) => `webauthn:challenge:${id}`;

/** The cookie that holds a ceremony's challenge ID until it is verified. */
export function challengeCookie(challengeId: string) {
  return {
    name: CHALLENGE_COOKIE,
    value: challengeId,
    httpOnly: true,
    secure: true,
    sameSite: "strict" as const,
    path: "/",
    maxAge: CHALLENGE_TTL_SECONDS,
  };
}

/** What a challenge was issued for. A registration also names the account it adds to. */
type Ceremony =
  { kind: "register"; challenge: string; userId: string; newUser: boolean } | { kind: "login"; challenge: string };

const RP_NAME = "Gipfelfenster";

/** The passkey's relying party: this site's host and origin, as the request sees them. */
function relyingParty(request: Request) {
  return { rpID: new URL(request.url).hostname, origin: siteOrigin(request) };
}

async function saveCeremony(ceremony: Ceremony): Promise<string> {
  const id = newId();
  await db().set(challengeKey(id), ceremony, { ex: CHALLENGE_TTL_SECONDS });
  return id;
}

/** The ceremony for a challenge ID, which can only be used once. */
async function takeCeremony(id: string | undefined): Promise<Ceremony | null> {
  return id ? db().getdel<Ceremony>(challengeKey(id)) : null;
}

/** Shown in the passkey manager; there are no usernames, so it names the site and the date. */
function passkeyLabel(): string {
  const date = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich" }).format(new Date());
  return `${RP_NAME} (${date})`;
}

/**
 * Options for creating a passkey. Signed in, it adds a passkey to that account;
 * signed out, the account is created when the passkey is verified.
 */
export async function registrationOptions(
  request: Request,
  signedInUser: string | null,
): Promise<{ options: PublicKeyCredentialCreationOptionsJSON; challengeId: string }> {
  const { rpID } = relyingParty(request);
  const userId = signedInUser ?? newId();
  const existing = signedInUser ? Object.keys(await getPasskeys(signedInUser)) : [];
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userID: new TextEncoder().encode(userId),
    userName: passkeyLabel(),
    attestationType: "none",
    excludeCredentials: existing.map((id) => ({ id })),
    authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
  });
  const challengeId = await saveCeremony({
    kind: "register",
    challenge: options.challenge,
    userId,
    newUser: !signedInUser,
  });
  return { options, challengeId };
}

/**
 * Check a new passkey and store it. Returns the account it belongs to, or null if it
 * doesn't verify. A registration started while signed in only adds to that account.
 */
export async function verifyRegistration(
  request: Request,
  challengeId: string | undefined,
  response: RegistrationResponseJSON,
  signedInUser: string | null,
): Promise<string | null> {
  const ceremony = await takeCeremony(challengeId);
  if (ceremony?.kind !== "register" || (!ceremony.newUser && ceremony.userId !== signedInUser)) {
    return null;
  }
  const { rpID, origin } = relyingParty(request);
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: ceremony.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: REQUIRE_USER_VERIFICATION,
  }).catch(() => null);
  if (!result?.verified) {
    return null;
  }
  const { credential } = result.registrationInfo;
  if (ceremony.newUser) {
    await createUser(ceremony.userId);
  } else if (!(await userExists(ceremony.userId))) {
    return null;
  }
  await addPasskey(ceremony.userId, credential.id, {
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: credential.transports,
    created: Date.now(),
  });
  return ceremony.userId;
}

/** Options for signing in with any passkey the browser has for this site. */
export async function authenticationOptions(
  request: Request,
): Promise<{ options: PublicKeyCredentialRequestOptionsJSON; challengeId: string }> {
  const { rpID } = relyingParty(request);
  const options = await generateAuthenticationOptions({ rpID, userVerification: "preferred" });
  const challengeId = await saveCeremony({ kind: "login", challenge: options.challenge });
  return { options, challengeId };
}

/** Check a passkey sign-in. Returns the account, or null if it doesn't verify. */
export async function verifyAuthentication(
  request: Request,
  challengeId: string | undefined,
  response: AuthenticationResponseJSON,
): Promise<string | null> {
  const ceremony = await takeCeremony(challengeId);
  if (ceremony?.kind !== "login") {
    return null;
  }
  const userId = await findUserByPasskey(response.id);
  const passkey = userId ? await getPasskey(userId, response.id) : null;
  if (!userId || !passkey) {
    return null;
  }
  const { rpID, origin } = relyingParty(request);
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: ceremony.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: REQUIRE_USER_VERIFICATION,
    credential: {
      id: response.id,
      publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
      counter: passkey.counter,
      transports: passkey.transports,
    },
  }).catch(() => null);
  if (!result?.verified) {
    return null;
  }
  await updatePasskeyCounter(userId, response.id, result.authenticationInfo.newCounter);
  return userId;
}

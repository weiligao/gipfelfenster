import type * as SimpleWebAuthn from "@simplewebauthn/server";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeUpstash } from "../../../e2e/fake-upstash";

vi.mock("@/server/redis", async () => {
  const { Redis } = await import("@upstash/redis");
  return { redis: new Redis({ url: "https://fake-upstash.test", token: "test" }) };
});

const verify = vi.hoisted(() => ({ registration: vi.fn(), authentication: vi.fn() }));
vi.mock("@simplewebauthn/server", async (importOriginal) => ({
  ...(await importOriginal<typeof SimpleWebAuthn>()),
  verifyRegistrationResponse: verify.registration,
  verifyAuthenticationResponse: verify.authentication,
}));

import { authenticationOptions, registrationOptions, verifyAuthentication, verifyRegistration } from "./passkeys";
import { addPasskey, createUser, findUserByPasskey, getAccount, getPasskey } from "./users";

const request = new Request("https://gipfel.test/api/auth/passkey/register/options", { method: "POST" });
const registration = { id: "new-cred" } as RegistrationResponseJSON;
const login = (id: string) => ({ id }) as AuthenticationResponseJSON;

function verifiedRegistration(id = "new-cred") {
  verify.registration.mockResolvedValue({
    verified: true,
    registrationInfo: {
      credential: { id, publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ["internal"] },
    },
  });
}

beforeEach(() => {
  const fake = createFakeUpstash();
  vi.stubGlobal("fetch", fake.fetch);
  verify.registration.mockReset();
  verify.authentication.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("creating a passkey", () => {
  it("creates the account when signed out, checking against this site", async () => {
    const { options, challengeId } = await registrationOptions(request, null);
    expect(options.rp).toEqual({ name: "Gipfelfenster", id: "gipfel.test" });
    expect(options.authenticatorSelection).toMatchObject({ residentKey: "required" });
    verifiedRegistration();

    const userId = await verifyRegistration(request, challengeId, registration, null);

    expect(userId).toEqual(expect.any(String));
    expect(verify.registration).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedChallenge: options.challenge,
        expectedOrigin: "https://gipfel.test",
        expectedRPID: "gipfel.test",
      }),
    );
    await expect(findUserByPasskey("new-cred")).resolves.toBe(userId);
    await expect(getPasskey(userId ?? "", "new-cred")).resolves.toMatchObject({ publicKey: "AQID", counter: 0 });
  });

  it("uses a challenge only once", async () => {
    const { challengeId } = await registrationOptions(request, null);
    verifiedRegistration();
    await verifyRegistration(request, challengeId, registration, null);
    await expect(verifyRegistration(request, challengeId, registration, null)).resolves.toBeNull();
    await expect(verifyRegistration(request, undefined, registration, null)).resolves.toBeNull();
  });

  it("adds to the signed-in account, leaving out its passkeys", async () => {
    await createUser("u1");
    await addPasskey("u1", "old-cred", { publicKey: "AQ", counter: 0, created: 1 });
    const { options, challengeId } = await registrationOptions(request, "u1");
    expect(options.excludeCredentials?.map((c) => c.id)).toEqual(["old-cred"]);
    verifiedRegistration();

    await expect(verifyRegistration(request, challengeId, registration, "u1")).resolves.toBe("u1");
    await expect(getAccount("u1")).resolves.toMatchObject({ passkeys: [{ id: "old-cred" }, { id: "new-cred" }] });
  });

  it("refuses to add to an account other than the one that started", async () => {
    await createUser("u1");
    const { challengeId } = await registrationOptions(request, "u1");
    verifiedRegistration();
    await expect(verifyRegistration(request, challengeId, registration, "u2")).resolves.toBeNull();
  });

  it("stores nothing when the passkey doesn't verify", async () => {
    const { challengeId } = await registrationOptions(request, null);
    verify.registration.mockRejectedValue(new Error("bad signature"));
    await expect(verifyRegistration(request, challengeId, registration, null)).resolves.toBeNull();
    await expect(findUserByPasskey("new-cred")).resolves.toBeNull();
  });
});

describe("signing in with a passkey", () => {
  beforeEach(async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", { publicKey: "AQID", counter: 3, created: 1 });
  });

  it("signs in to the passkey's account and updates its counter", async () => {
    const { options, challengeId } = await authenticationOptions(request);
    expect(options.allowCredentials ?? []).toEqual([]);
    verify.authentication.mockResolvedValue({ verified: true, authenticationInfo: { newCounter: 4 } });

    await expect(verifyAuthentication(request, challengeId, login("cred"))).resolves.toBe("u1");
    expect(verify.authentication).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedChallenge: options.challenge,
        credential: expect.objectContaining({ id: "cred", counter: 3, publicKey: new Uint8Array([1, 2, 3]) }),
      }),
    );
    await expect(getPasskey("u1", "cred")).resolves.toMatchObject({ counter: 4 });
  });

  it("refuses an unknown passkey, a failed check, and a registration challenge", async () => {
    verify.authentication.mockResolvedValue({ verified: false, authenticationInfo: { newCounter: 0 } });
    const first = await authenticationOptions(request);
    await expect(verifyAuthentication(request, first.challengeId, login("unknown"))).resolves.toBeNull();
    const second = await authenticationOptions(request);
    await expect(verifyAuthentication(request, second.challengeId, login("cred"))).resolves.toBeNull();
    const register = await registrationOptions(request, null);
    await expect(verifyAuthentication(request, register.challengeId, login("cred"))).resolves.toBeNull();
  });
});

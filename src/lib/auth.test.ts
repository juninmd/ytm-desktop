import { describe, expect, it } from "vitest";
import { revocationFailed, signOut } from "./auth";

describe("revocationFailed (#52)", () => {
  it("flags a sign-out whose revocation Google did not confirm", () => {
    expect(revocationFailed({ revoked: false })).toBe(true);
  });

  it("stays quiet when the grant was revoked", () => {
    expect(revocationFailed({ revoked: true })).toBe(false);
  });

  it("does not invent a failure from a missing outcome", () => {
    expect(revocationFailed(null)).toBe(false);
    expect(revocationFailed(undefined)).toBe(false);
  });
});

describe("signOut in the browser preview", () => {
  it("reports the simulated grant as revoked", async () => {
    await expect(signOut()).resolves.toEqual({ revoked: true });
  });
});

import { beforeAll, describe, expect, it } from "vitest";
import { hashPasscode, verifyPasscode } from "@/server/auth/passcode";
import { readSession, roleAllows, signSession } from "@/server/auth/session";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
});

describe("passcode hashing", () => {
  it("verifies the right passcode and rejects others", async () => {
    const h = await hashPasscode("4821");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPasscode("4821", h)).toBe(true);
    expect(await verifyPasscode("4822", h)).toBe(false);
    expect(await verifyPasscode("4821", "garbage")).toBe(false);
  });
  it("salts each hash", async () => {
    expect(await hashPasscode("4821")).not.toBe(await hashPasscode("4821"));
  });
  it("rejects too-short passcodes", async () => {
    await expect(hashPasscode("12")).rejects.toThrow();
  });
});

describe("session tokens", () => {
  it("round-trips the role", async () => {
    expect(await readSession(await signSession("staff"))).toBe("staff");
    expect(await readSession(await signSession("admin"))).toBe("admin");
  });
  it("rejects tampered or missing tokens", async () => {
    const t = await signSession("staff");
    expect(await readSession(t.slice(0, -2) + "xx")).toBeNull();
    expect(await readSession(undefined)).toBeNull();
  });
  it("admin includes staff; staff cannot do admin", () => {
    expect(roleAllows("admin", "staff")).toBe(true);
    expect(roleAllows("staff", "admin")).toBe(false);
    expect(roleAllows(null, "staff")).toBe(false);
  });
});

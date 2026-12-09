import "server-only";
import { eq } from "drizzle-orm";
import { verifyPasscode } from "./passcode";
import type { Role } from "./session";

/**
 * Returns the role a passcode unlocks, checking admin first.
 * Hashes live in setting('passcode.admin' / 'passcode.staff') once seeded. Before the DB is seeded
 * (first deploy), falls back to the ADMIN_PASSCODE / STAFF_PASSCODE env vars.
 */
export async function roleForPasscode(passcode: string): Promise<Role | null> {
  const hashes = await loadHashes();
  for (const role of ["admin", "staff"] as const) {
    const stored = hashes[role];
    if (stored) {
      if (await verifyPasscode(passcode, stored)) return role;
    } else {
      const env = role === "admin" ? process.env.ADMIN_PASSCODE : process.env.STAFF_PASSCODE;
      if (env && env.length >= 4 && constantTimeEqual(passcode, env)) return role;
    }
  }
  return null;
}

async function loadHashes(): Promise<Partial<Record<Role, string>>> {
  if (!process.env.DATABASE_URL) return {};
  try {
    const { db } = await import("@/server/db/client");
    const { setting } = await import("@/server/db/schema");
    const out: Partial<Record<Role, string>> = {};
    for (const role of ["admin", "staff"] as const) {
      const rows = await db.select().from(setting).where(eq(setting.key, `passcode.${role}`)).limit(1);
      const v = rows[0]?.value;
      if (typeof v === "string") out[role] = v;
    }
    return out;
  } catch (err) {
    console.error("Could not read passcode hashes; using env fallback", err);
    return {};
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

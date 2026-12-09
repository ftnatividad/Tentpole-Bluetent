import { jwtVerify, SignJWT } from "jose";

/**
 * Shared-passcode session (no user accounts). Role 'admin' includes everything 'staff' can do.
 * This module is used by proxy.ts and server code; it must not import the DB.
 */
export type Role = "staff" | "admin";
export const SESSION_COOKIE = "bt_session";
/** Staff stay signed in on shop devices for 30 days; admin sessions are short. */
export const SESSION_TTL_SECONDS: Record<Role, number> = { staff: 60 * 60 * 24 * 30, admin: 60 * 60 * 8 };

function secretKey(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set and at least 32 characters");
  return new TextEncoder().encode(s);
}

export async function signSession(role: Role): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS[role]}s`)
    .sign(secretKey());
}

export async function readSession(token: string | undefined): Promise<Role | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.role === "admin" || payload.role === "staff" ? payload.role : null;
  } catch {
    return null;
  }
}

export function roleAllows(role: Role | null, required: Role): boolean {
  if (!role) return false;
  return required === "staff" ? true : role === "admin";
}

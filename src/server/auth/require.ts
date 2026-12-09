import "server-only";
import { cookies } from "next/headers";
import { readSession, roleAllows, SESSION_COOKIE, type Role } from "./session";

/** Defence in depth for route handlers / server actions (proxy.ts already gates pages and APIs). */
export async function currentRole(): Promise<Role | null> {
  const store = await cookies();
  return readSession(store.get(SESSION_COOKIE)?.value);
}

export class AuthError extends Error {
  constructor(public status: 401 | 403) {
    super(status === 401 ? "Not signed in" : "Admin passcode required");
  }
}

export async function requireRole(required: Role): Promise<Role> {
  const role = await currentRole();
  if (!role) throw new AuthError(401);
  if (!roleAllows(role, required)) throw new AuthError(403);
  return role;
}

import { NextResponse, type NextRequest } from "next/server";
import { readSession, roleAllows, SESSION_COOKIE, type Role } from "@/server/auth/session";

/** Paths anyone can reach (login and PWA assets). Everything else needs a staff or admin session. */
const PUBLIC = [/^\/login$/, /^\/api\/auth\/login$/, /^\/manifest\.webmanifest$/, /^\/icons\//, /^\/brand\//,/^\/favicon\.ico$/, /^\/apple-touch-icon/];
const ADMIN_ONLY = [/^\/admin(\/|$)/, /^\/api\/admin(\/|$)/];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();

  const role = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  const required: Role = ADMIN_ONLY.some((r) => r.test(pathname)) ? "admin" : "staff";
  if (roleAllows(role, required)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: role ? "Admin passcode required" : "Not signed in" }, { status: role ? 403 : 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}${role ? "&need=admin" : ""}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};

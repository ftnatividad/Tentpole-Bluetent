import { NextResponse } from "next/server";
import { z } from "zod";
import { roleForPasscode } from "@/server/auth/login";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/server/auth/session";

const Body = z.object({ passcode: z.string().min(1).max(64) });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a passcode" }, { status: 400 });

  const role = await roleForPasscode(parsed.data.passcode);
  if (!role) {
    await new Promise((r) => setTimeout(r, 700)); // slow down guessing
    return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  }
  const res = NextResponse.json({ role });
  res.cookies.set(SESSION_COOKIE, await signSession(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS[role],
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

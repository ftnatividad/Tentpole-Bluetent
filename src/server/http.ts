import "server-only";
import { unstable_rethrow } from "next/navigation";
import { connection, NextResponse } from "next/server";
import type { z } from "zod";
import { AuthError, requireRole } from "@/server/auth/require";
import type { Role } from "@/server/auth/session";

import { HttpError } from "@/server/errors";

export { HttpError };

/** Route-handler wrapper: role check, JSON body validation, uniform errors. */
export function handler<S extends z.ZodType | null>(
  role: Role,
  schema: S,
  fn: (body: S extends z.ZodType ? z.infer<S> : null, req: Request) => Promise<unknown>,
) {
  return async (req: Request) => {
    try {
      await connection(); // always run at request time (never prerendered at build)
      await requireRole(role);
      let body = null as S extends z.ZodType ? z.infer<S> : null;
      if (schema) {
        const parsed = schema.safeParse(await req.json().catch(() => ({})));
        if (!parsed.success) return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
        body = parsed.data as typeof body;
      }
      return NextResponse.json(await fn(body, req));
    } catch (err) {
      unstable_rethrow(err); // let Next's own control-flow errors (prerender bail-out) through
      if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
      if (err instanceof HttpError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
      console.error(err);
      return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
  };
}

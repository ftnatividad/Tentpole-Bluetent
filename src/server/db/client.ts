import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

declare global {
  var __btDb: Db | undefined;
}

/** Created on first use (not at import), so builds and pages without DB access never need DATABASE_URL. */
function getDb(): Db {
  if (globalThis.__btDb) return globalThis.__btDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  // prepare:false is required for Supabase's transaction pooler (port 6543).
  const instance = drizzle(postgres(url, { prepare: false, max: 5 }), { schema });
  globalThis.__btDb = instance; // reuse across hot reloads and warm serverless invocations
  return instance;
}

export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __jalonPool?: Pool; __jalonDb?: Database };

function createPool() {
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
  });
  pool.on("error", (err) => console.error("[db] idle client error", err));
  return pool;
}

// Reuse the pool across hot reloads in development.
export const pool = globalForDb.__jalonPool ?? createPool();
export const db: Database = globalForDb.__jalonDb ?? drizzle(pool, { schema });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__jalonPool = pool;
  globalForDb.__jalonDb = db;
}

export { schema };

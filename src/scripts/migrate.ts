import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "@/lib/db";

/**
 * Applies pending SQL migrations. Runs as a one-shot container (compose),
 * an init step (podman) or a Helm pre-upgrade hook (Kubernetes).
 * A Postgres advisory lock makes concurrent runs safe.
 */
async function main() {
  const migrationsFolder = process.env.MIGRATIONS_DIR ?? path.join(process.cwd(), "drizzle");
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query("SELECT 1");
      break;
    } catch (err) {
      if (attempt >= 30) throw err;
      console.log(`[migrate] waiting for database (${attempt}/30)…`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  // Serialize concurrent runs (several replicas starting at once, Helm hook + manual run…).
  const lock = await pool.connect();
  try {
    await lock.query("SELECT pg_advisory_lock(727274)");
    console.log(`[migrate] applying migrations from ${migrationsFolder}`);
    await migrate(db, { migrationsFolder });
    console.log("[migrate] database is up to date");
  } finally {
    await lock.query("SELECT pg_advisory_unlock(727274)").catch(() => undefined);
    lock.release();
  }
  await pool.end();
}

main().catch(async (err) => {
  console.error("[migrate] failed", err);
  await pool.end().catch(() => undefined);
  process.exit(1);
});

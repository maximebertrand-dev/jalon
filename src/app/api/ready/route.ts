import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { APP_VERSION } from "@/lib/env";

/** Readiness probe: the database is reachable and migrated. */
export async function GET() {
  try {
    // Fails until migrations have created the schema, so traffic waits for them.
    await pool.query("SELECT 1 FROM projects LIMIT 1");
    return NextResponse.json({ status: "ready", version: APP_VERSION }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { status: "unavailable", error: err instanceof Error ? err.message : String(err) },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}

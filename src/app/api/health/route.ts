import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/env";

/** Liveness probe: the process is up and serving requests. */
export function GET() {
  return NextResponse.json({ status: "ok", version: APP_VERSION }, { headers: { "cache-control": "no-store" } });
}

import "server-only";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { apiKeys } from "@/lib/db/schema";

export type ApiContext = { organizationId: string };

/** Authenticates `Authorization: Bearer jl_…` API keys. */
export async function authenticateApi(request: Request): Promise<ApiContext | NextResponse> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token.startsWith("jl_")) return apiError(401, "missing_api_key", "Provide an API key as a Bearer token.");
  const [row] = await db
    .select({ id: apiKeys.id, organizationId: apiKeys.organizationId })
    .from(apiKeys)
    .where(eq(apiKeys.keyHash, sha256(token)))
    .limit(1);
  if (!row) return apiError(401, "invalid_api_key", "This API key is invalid or was revoked.");
  void db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, row.id))
    .catch(() => undefined);
  return { organizationId: row.organizationId };
}

export function apiError(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json({ error: { code, message, details } }, { status });
}

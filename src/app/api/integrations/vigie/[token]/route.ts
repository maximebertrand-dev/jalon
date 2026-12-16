import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { integrations, projects } from "@/lib/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { handleVigieEvent, vigieEventSchema } from "@/lib/vigie";

/**
 * Inbound webhook for Vigie. In Vigie: Notifications → Webhook → paste
 * `https://<jalon>/api/integrations/vigie/<token>`.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/integrations/vigie/[token]">) {
  const { token } = await ctx.params;
  if (!token.startsWith("jlv_") || !rateLimit(`vigie:${token.slice(0, 16)}`, 120, 60_000)) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }
  const [row] = await db
    .select({ integration: integrations, projectKey: projects.key, archivedAt: projects.archivedAt })
    .from(integrations)
    .innerJoin(projects, eq(projects.id, integrations.projectId))
    .where(eq(integrations.tokenHash, sha256(token)))
    .limit(1);
  if (!row) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const parsed = vigieEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "invalid_payload", issues: parsed.error.issues }, { status: 422 });
  }
  if (row.archivedAt) return NextResponse.json({ ok: true, action: "ignored", reason: "project_archived" });

  const outcome = await handleVigieEvent(row.integration, row.projectKey, parsed.data);
  return NextResponse.json({ ok: true, ...outcome });
}

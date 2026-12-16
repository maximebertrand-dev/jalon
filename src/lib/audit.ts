import { db } from "@/lib/db";
import { auditLogs } from "@/lib/db/schema";

export async function audit(entry: {
  organizationId: string | null;
  actorId: string | null;
  action: string;
  target?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values(entry);
  } catch (err) {
    // Auditing must never break the user-facing action.
    console.error("[audit] failed to write entry", err);
  }
}

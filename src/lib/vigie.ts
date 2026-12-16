import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { comments, integrations, tickets, type Integration, type TicketPriority } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { assertPublicHost } from "@/lib/net-guard";
import { createTicket, updateTicketField, type Actor } from "@/lib/ticket-service";
import { OPEN_STATUSES } from "@/lib/tickets";

/**
 * Payload sent by Vigie "Webhook" notification channels.
 * See https://github.com/maximebertrand-dev/vigie (src/lib/notifications).
 */
export const vigieEventSchema = z.object({
  event: z.enum(["monitor.down", "monitor.recovered", "incident.created", "incident.updated", "incident.resolved", "test"]),
  title: z.string().max(300),
  message: z.string().max(10_000).default(""),
  severity: z.enum(["info", "success", "warning", "critical"]).default("info"),
  url: z.string().url().max(500).optional(),
  data: z
    .object({
      monitorId: z.string().optional(),
      incidentId: z.string().nullable().optional(),
      impact: z.enum(["none", "minor", "major", "critical"]).optional(),
      status: z.string().optional(),
      error: z.string().nullable().optional(),
      latencyMs: z.number().nullable().optional(),
    })
    .passthrough()
    .default({}),
  timestamp: z.string().optional(),
});

export type VigieEvent = z.infer<typeof vigieEventSchema>;
export type VigieOutcome = { action: "created" | "commented" | "closed" | "ignored" | "test"; ticket?: string };

const VIGIE: Actor = { id: null, label: "Vigie" };

const IMPACT_PRIORITY: Record<string, TicketPriority> = { critical: "urgent", major: "high", minor: "medium", none: "low" };

export function priorityFor(event: VigieEvent): TicketPriority {
  if (event.data.impact) return IMPACT_PRIORITY[event.data.impact];
  return event.severity === "critical" ? "urgent" : event.severity === "warning" ? "high" : "medium";
}

/** Deduplication keys, most specific first: the Vigie incident, then the monitor. */
export function externalKeys(event: VigieEvent): string[] {
  const keys: string[] = [];
  if (event.data.incidentId) keys.push(`incident:${event.data.incidentId}`);
  if (event.data.monitorId) keys.push(`monitor:${event.data.monitorId}`);
  return keys;
}

function describeEvent(event: VigieEvent): string {
  const lines = [event.message.trim()];
  if (event.data.error) lines.push("", `**Error:** \`${event.data.error}\``);
  if (event.url) lines.push("", `[Open in Vigie](${event.url})`);
  lines.push("", `_Created automatically from a Vigie \`${event.event}\` event._`);
  return lines.join("\n");
}

async function findTicket(projectId: string, keys: string[], openOnly: boolean) {
  if (keys.length === 0) return null;
  const [ticket] = await db
    .select()
    .from(tickets)
    .where(
      and(
        eq(tickets.projectId, projectId),
        eq(tickets.externalSource, "vigie"),
        inArray(tickets.externalId, keys),
        openOnly ? inArray(tickets.status, OPEN_STATUSES) : undefined,
      ),
    )
    .orderBy(desc(tickets.createdAt))
    .limit(1);
  return ticket ?? null;
}

async function comment(ticketId: string, body: string) {
  await db.insert(comments).values({ ticketId, authorLabel: "Vigie", body });
  await db.update(tickets).set({ updatedAt: new Date() }).where(eq(tickets.id, ticketId));
}

/** Applies a Vigie event to the integration's project. Idempotent per Vigie incident. */
export async function handleVigieEvent(integration: Integration, projectKey: string, event: VigieEvent): Promise<VigieOutcome> {
  await db
    .update(integrations)
    .set({ lastEventAt: new Date(), lastEventKind: event.event, eventsReceived: sql`${integrations.eventsReceived} + 1` })
    .where(eq(integrations.id, integration.id));

  if (event.event === "test") return { action: "test" };
  const keys = externalKeys(event);
  const ref = (n: number) => `${projectKey}-${n}`;

  switch (event.event) {
    case "monitor.down":
    case "incident.created": {
      const existing = await findTicket(integration.projectId, keys, true);
      if (existing) {
        await comment(existing.id, `**${event.title}**\n\n${event.message}`);
        return { action: "commented", ticket: ref(existing.number) };
      }
      const ticket = await createTicket(
        {
          projectId: integration.projectId,
          title: event.title,
          description: describeEvent(event),
          type: "incident",
          status: "todo",
          priority: priorityFor(event),
          assigneeId: integration.settings.defaultAssigneeId ?? null,
          externalSource: "vigie",
          externalId: keys[0] ?? null,
          externalUrl: event.url ?? null,
        },
        VIGIE,
      );
      return { action: "created", ticket: ref(ticket.number) };
    }
    case "incident.updated": {
      const existing = await findTicket(integration.projectId, keys, false);
      if (!existing) return { action: "ignored" };
      await comment(existing.id, `**Status: ${event.data.status ?? "update"}**\n\n${event.message}`);
      return { action: "commented", ticket: ref(existing.number) };
    }
    case "monitor.recovered":
    case "incident.resolved": {
      const existing = await findTicket(integration.projectId, keys, true);
      if (!existing) return { action: "ignored" };
      await comment(existing.id, `✅ **${event.title}**\n\n${event.message}`);
      if (integration.settings.autoClose) {
        await updateTicketField(existing, "status", "done", VIGIE);
        return { action: "closed", ticket: ref(existing.number) };
      }
      return { action: "commented", ticket: ref(existing.number) };
    }
  }
}

// --- Service health (Vigie public status API) --------------------------------

const statusSchema = z.object({
  page: z.object({ title: z.string(), slug: z.string() }),
  status: z.enum(["operational", "degraded", "outage", "unknown"]),
  components: z.array(z.object({ id: z.string(), name: z.string(), status: z.string(), uptime90d: z.number().nullable() })),
  incidents: z.array(z.object({ id: z.string(), title: z.string(), status: z.string(), resolvedAt: z.string().nullable() })),
});

export type VigieHealth = z.infer<typeof statusSchema> & { pageUrl: string };

export async function fetchVigieHealth(
  baseUrl: string,
  slug: string,
): Promise<{ ok: true; health: VigieHealth } | { ok: false; error: string }> {
  try {
    const base = baseUrl.replace(/\/+$/, "");
    if (env.blockPrivateTargets) await assertPublicHost(new URL(base).hostname);
    const res = await fetch(`${base}/api/public/status/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
      redirect: env.blockPrivateTargets ? "error" : "follow",
      headers: { accept: "application/json", "user-agent": "Jalon/1.0" },
    });
    if (!res.ok) return { ok: false, error: res.status === 404 ? "Status page not found" : `HTTP ${res.status}` };
    const parsed = statusSchema.safeParse(await res.json());
    if (!parsed.success) return { ok: false, error: "Unexpected response from Vigie" };
    return { ok: true, health: { ...parsed.data, pageUrl: `${base}/s/${slug}` } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

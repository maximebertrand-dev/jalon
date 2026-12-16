import { pool } from "@/lib/db";
import { APP_VERSION, env } from "@/lib/env";

/** Prometheus exposition. Protect with METRICS_TOKEN (Bearer) when reachable from outside. */
export async function GET(request: Request) {
  if (env.METRICS_TOKEN && request.headers.get("authorization") !== `Bearer ${env.METRICS_TOKEN}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const [byStatus, totals] = await Promise.all([
    pool.query<{ status: string; count: number }>("SELECT status, count(*)::int AS count FROM tickets GROUP BY status"),
    pool.query<{ projects: number; users: number; vigie_events: number }>(
      `SELECT (SELECT count(*)::int FROM projects WHERE archived_at IS NULL) AS projects,
              (SELECT count(*)::int FROM users) AS users,
              (SELECT coalesce(sum(events_received), 0)::int FROM integrations) AS vigie_events`,
    ),
  ]);
  const t = totals.rows[0];
  const lines = [
    "# HELP jalon_info Build information.",
    "# TYPE jalon_info gauge",
    `jalon_info{version="${APP_VERSION}",edition="${env.JALON_EDITION}"} 1`,
    "# HELP jalon_tickets Tickets by status.",
    "# TYPE jalon_tickets gauge",
    ...["backlog", "todo", "in_progress", "in_review", "done", "cancelled"].map(
      (s) => `jalon_tickets{status="${s}"} ${byStatus.rows.find((r) => r.status === s)?.count ?? 0}`,
    ),
    "# HELP jalon_projects Active projects.",
    "# TYPE jalon_projects gauge",
    `jalon_projects ${t.projects}`,
    "# HELP jalon_users Registered users.",
    "# TYPE jalon_users gauge",
    `jalon_users ${t.users}`,
    "# HELP jalon_vigie_events_total Events received from Vigie.",
    "# TYPE jalon_vigie_events_total counter",
    `jalon_vigie_events_total ${t.vigie_events}`,
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain; version=0.0.4; charset=utf-8", "cache-control": "no-store" },
  });
}

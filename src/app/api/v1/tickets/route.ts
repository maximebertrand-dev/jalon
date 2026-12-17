import { NextResponse } from "next/server";
import { apiError, authenticateApi } from "@/lib/api-auth";
import type { TicketPriority, TicketStatus, TicketType } from "@/lib/db/schema";
import { getProjectByKey, listTickets } from "@/lib/queries";
import { createTicket } from "@/lib/ticket-service";
import { TICKET_PRIORITIES, TICKET_STATUSES, TICKET_TYPES } from "@/lib/tickets";
import { ticketSchema } from "@/lib/validation";

function list<T extends string>(value: string | null, allowed: readonly T[]): T[] | undefined {
  if (!value) return undefined;
  return value.split(",").filter((v): v is T => (allowed as readonly string[]).includes(v));
}

/** GET /api/v1/tickets?project=WEB&status=todo,in_progress&priority=urgent&q=login */
export async function GET(request: Request) {
  const auth = await authenticateApi(request);
  if (auth instanceof NextResponse) return auth;
  const params = new URL(request.url).searchParams;
  const project = await getProjectByKey(auth.organizationId, params.get("project") ?? "");
  if (!project) return apiError(400, "project_required", "Pass ?project=<KEY> of an existing project.");
  const rows = await listTickets(
    project.id,
    {
      q: params.get("q") ?? undefined,
      status: list<TicketStatus>(params.get("status"), TICKET_STATUSES),
      priority: list<TicketPriority>(params.get("priority"), TICKET_PRIORITIES),
      type: list<TicketType>(params.get("type"), TICKET_TYPES),
      includeClosed: true,
    },
    "",
  );
  return NextResponse.json({
    data: rows.map(({ id: _id, sortOrder: _s, sprintId: _sp, assigneeId: _a, ...t }) => ({
      ref: `${project.key}-${t.number}`,
      ...t,
    })),
  });
}

/** POST /api/v1/tickets { project, title, description?, type?, status?, priority?, startDate?, dueDate?, estimate? } */
export async function POST(request: Request) {
  const auth = await authenticateApi(request);
  if (auth instanceof NextResponse) return auth;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return apiError(400, "invalid_json", "Request body must be a JSON object.");
  const project = await getProjectByKey(auth.organizationId, String(body.project ?? ""));
  if (!project) return apiError(422, "unknown_project", "Field `project` must be the key of an existing project.");

  const input = Object.fromEntries(
    Object.entries(body)
      // References are not accepted from the API: they would need a tenant check.
      .filter(([k]) => !["project", "assigneeId", "sprintId", "milestoneId"].includes(k))
      .map(([k, v]) => [k, v === null || v === undefined ? undefined : String(v)]),
  );
  const parsed = ticketSchema.safeParse(input);
  if (!parsed.success) return apiError(422, "validation_failed", "Invalid ticket.", parsed.error.issues);
  const ticket = await createTicket({ ...parsed.data, projectId: project.id }, { id: null, label: "API" });
  return NextResponse.json(
    { data: { ref: `${project.key}-${ticket.number}`, number: ticket.number, title: ticket.title, status: ticket.status } },
    { status: 201 },
  );
}

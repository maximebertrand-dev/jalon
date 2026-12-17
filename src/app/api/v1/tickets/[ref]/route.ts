import { NextResponse } from "next/server";
import { apiError, authenticateApi } from "@/lib/api-auth";
import { getTicket } from "@/lib/queries";
import { updateTicketField } from "@/lib/ticket-service";
import { parseTicketRef } from "@/lib/tickets";
import { ticketFieldSchema } from "@/lib/validation";

async function load(request: Request, ctx: RouteContext<"/api/v1/tickets/[ref]">) {
  const auth = await authenticateApi(request);
  if (auth instanceof NextResponse) return { error: auth };
  const parsed = parseTicketRef((await ctx.params).ref);
  const data = parsed ? await getTicket(auth.organizationId, parsed.key, parsed.number) : null;
  if (!data) return { error: apiError(404, "not_found", "Ticket not found.") };
  return { data };
}

export async function GET(request: Request, ctx: RouteContext<"/api/v1/tickets/[ref]">) {
  const { data, error } = await load(request, ctx);
  if (error) return error;
  const t = data.ticket;
  return NextResponse.json({
    data: {
      ref: `${data.project.key}-${t.number}`,
      title: t.title,
      description: t.description,
      type: t.type,
      status: t.status,
      priority: t.priority,
      assignee: data.assigneeName,
      reporter: data.reporterName,
      estimate: t.estimate,
      startDate: t.startDate,
      dueDate: t.dueDate,
      external: t.externalSource ? { source: t.externalSource, id: t.externalId, url: t.externalUrl } : null,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      comments: data.comments.map(({ comment, authorName }) => ({
        author: authorName ?? comment.authorLabel,
        body: comment.body,
        createdAt: comment.createdAt,
      })),
    },
  });
}

/** PATCH /api/v1/tickets/WEB-42 { "status": "done", "priority": "high" } — one or more simple fields. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/v1/tickets/[ref]">) {
  const { data, error } = await load(request, ctx);
  if (error) return error;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return apiError(400, "invalid_json", "Request body must be a JSON object.");
  const allowed = ["title", "description", "type", "status", "priority", "estimate", "startDate", "dueDate"];
  const updates = [];
  for (const [field, value] of Object.entries(body)) {
    if (!allowed.includes(field)) return apiError(422, "unsupported_field", `Field "${field}" cannot be updated via the API.`);
    const parsed = ticketFieldSchema.safeParse({ field, value: value === null ? "" : String(value) });
    if (!parsed.success) return apiError(422, "validation_failed", `Invalid value for "${field}".`, parsed.error.issues);
    updates.push(parsed.data);
  }
  const start =
    updates.find((u) => u.field === "startDate")?.value ??
    (updates.some((u) => u.field === "startDate") ? null : data.ticket.startDate);
  const due =
    updates.find((u) => u.field === "dueDate")?.value ??
    (updates.some((u) => u.field === "dueDate") ? null : data.ticket.dueDate);
  if (typeof start === "string" && typeof due === "string" && start > due) {
    return apiError(422, "validation_failed", "`startDate` must be on or before `dueDate`.");
  }
  let current = data.ticket;
  for (const u of updates) {
    await updateTicketField(current, u.field, u.value, { id: null, label: "API" });
    current = { ...current, [u.field]: u.value };
  }
  return NextResponse.json({ data: { ref: `${data.project.key}-${current.number}`, updated: updates.map((u) => u.field) } });
}

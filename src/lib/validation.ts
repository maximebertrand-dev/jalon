import { z } from "zod";
import { SWOT_QUADRANTS } from "@/lib/planning";
import { TICKET_PRIORITIES, TICKET_STATUSES, TICKET_TYPES } from "@/lib/tickets";

const trimmed = (max = 120) => z.string().trim().min(1, "Required").max(max, `At most ${max} characters`);
const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const optionalDate = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use YYYY-MM-DD");
const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.uuid().safeParse(v).success, "Invalid value");
const optionalPoints = z
  .string()
  .optional()
  .transform((v) => (v ? Number(v) : null))
  .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100), "0–100 points");
const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true");

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));
export const passwordSchema = z.string().min(8, "Use at least 8 characters").max(200);
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "At least 3 characters")
  .max(48)
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "Lowercase letters, numbers and dashes only");
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #6366f1");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Required"),
  next: z.string().optional(),
});

export const signupSchema = z.object({
  name: trimmed(80),
  email: emailSchema,
  password: passwordSchema,
  organization: trimmed(80),
});

export const projectSchema = z.object({
  name: trimmed(80),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,5}$/, "2–6 letters or digits, starting with a letter"),
  description: optionalText(500),
  color: hexColor.default("#6366f1"),
  leadId: optionalUuid,
});

export const ticketSchema = z
  .object({
    title: trimmed(200),
    description: optionalText(20_000),
    type: z.enum(TICKET_TYPES).default("task"),
    status: z.enum(TICKET_STATUSES).default("todo"),
    priority: z.enum(TICKET_PRIORITIES).default("none"),
    assigneeId: optionalUuid,
    sprintId: optionalUuid,
    milestoneId: optionalUuid,
    estimate: optionalPoints,
    startDate: optionalDate,
    dueDate: optionalDate,
  })
  .refine((v) => !v.startDate || !v.dueDate || v.startDate <= v.dueDate, {
    path: ["dueDate"],
    message: "Due date must be on or after the start date",
  });

export type TicketInput = z.infer<typeof ticketSchema>;

/** Single-field inline updates from the ticket sidebar. */
export const ticketFieldSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("title"), value: trimmed(200) }),
  z.object({ field: z.literal("description"), value: optionalText(20_000) }),
  z.object({ field: z.literal("type"), value: z.enum(TICKET_TYPES) }),
  z.object({ field: z.literal("status"), value: z.enum(TICKET_STATUSES) }),
  z.object({ field: z.literal("priority"), value: z.enum(TICKET_PRIORITIES) }),
  z.object({ field: z.literal("assigneeId"), value: optionalUuid }),
  z.object({ field: z.literal("sprintId"), value: optionalUuid }),
  z.object({ field: z.literal("milestoneId"), value: optionalUuid }),
  z.object({ field: z.literal("estimate"), value: optionalPoints }),
  z.object({ field: z.literal("startDate"), value: optionalDate }),
  z.object({ field: z.literal("dueDate"), value: optionalDate }),
]);

const requiredDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/** Moving or resizing a bar on the Gantt chart. */
export const scheduleSchema = z
  .object({ startDate: requiredDate, dueDate: requiredDate })
  .refine((v) => v.startDate <= v.dueDate, { path: ["dueDate"], message: "Due date must be on or after the start date" });

export const milestoneSchema = z.object({
  name: trimmed(80),
  date: requiredDate,
  description: optionalText(300),
});

export const swotItemSchema = z.object({ quadrant: z.enum(SWOT_QUADRANTS), body: trimmed(300) });

export type TicketField = z.infer<typeof ticketFieldSchema>["field"];

export const commentSchema = z.object({ body: trimmed(10_000) });

export const sprintSchema = z
  .object({
    name: trimmed(80),
    goal: optionalText(300),
    startDate: optionalDate,
    endDate: optionalDate,
  })
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    path: ["endDate"],
    message: "End date must be after the start date",
  });

export const labelSchema = z.object({ name: trimmed(40), color: hexColor.default("#64748b") });

export const vigieSettingsSchema = z.object({
  baseUrl: optionalText(300).refine((v) => !v || /^https?:\/\/[^/]+/.test(v), "Enter an http(s):// URL"),
  statusPageSlug: optionalText(60).refine((v) => !v || /^[a-z0-9-]+$/.test(v), "Lowercase letters, numbers and dashes"),
  autoClose: checkbox,
  defaultAssigneeId: optionalUuid,
});

export const organizationSchema = z.object({ name: trimmed(80), slug: slugSchema });
export const inviteSchema = z.object({ email: emailSchema, role: z.enum(["admin", "member"]) });
export const apiKeySchema = z.object({ name: trimmed(60) });
export const profileSchema = z.object({ name: trimmed(80) });
export const passwordChangeSchema = z
  .object({ current: z.string().min(1, "Required"), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

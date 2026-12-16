import { Bookmark, Bug, CheckSquare, Siren, type LucideIcon } from "lucide-react";
import type { TicketPriority, TicketStatus, TicketType } from "@/lib/db/schema";
import { PRIORITY_META, STATUS_META, TYPE_META } from "@/lib/tickets";
import { cn } from "@/lib/utils";

/** Circle that fills up as the ticket progresses through the workflow. */
export function StatusIcon({ status, className }: { status: TicketStatus; className?: string }) {
  const color = STATUS_META[status].color;
  const fill = { backlog: 0, todo: 0, in_progress: 0.5, in_review: 0.75, done: 1, cancelled: 0 }[status];
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} aria-label={STATUS_META[status].label} role="img">
      <circle
        cx="8"
        cy="8"
        r="6.25"
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeDasharray={status === "backlog" ? "2.2 2" : undefined}
      />
      {fill > 0 && fill < 1 && <path d={arc(fill)} fill={color} />}
      {status === "done" && (
        <>
          <circle cx="8" cy="8" r="6.25" fill={color} />
          <path
            d="M5.3 8.2 7.1 10l3.6-3.8"
            fill="none"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {status === "cancelled" && (
        <path d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

function arc(fraction: number) {
  const angle = fraction * 2 * Math.PI;
  const x = 8 + 3.5 * Math.sin(angle);
  const y = 8 - 3.5 * Math.cos(angle);
  return `M8 8 L8 4.5 A3.5 3.5 0 ${fraction > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

export function StatusPill({ status }: { status: TicketStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <StatusIcon status={status} />
      {STATUS_META[status].label}
    </span>
  );
}

/** Signal-bars priority indicator, with an exclamation mark for urgent. */
export function PriorityIcon({ priority, className }: { priority: TicketPriority; className?: string }) {
  const label = PRIORITY_META[priority].label;
  if (priority === "urgent") {
    return (
      <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} role="img" aria-label={label}>
        <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="#ef4444" />
        <path d="M8 4.5v4.2" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="8" cy="11.2" r="1" fill="white" />
      </svg>
    );
  }
  const level = { high: 3, medium: 2, low: 1, none: 0 }[priority];
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} role="img" aria-label={label}>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={2 + i * 4.5}
          y={10 - i * 3}
          width="3"
          height={4 + i * 3}
          rx="1"
          className={i < level ? "fill-foreground/80" : "fill-muted-foreground/25"}
        />
      ))}
    </svg>
  );
}

const TYPE_ICON: Record<TicketType, { icon: LucideIcon; className: string }> = {
  task: { icon: CheckSquare, className: "text-sky-500" },
  bug: { icon: Bug, className: "text-red-500" },
  story: { icon: Bookmark, className: "text-emerald-500" },
  incident: { icon: Siren, className: "text-orange-500" },
};

export function TypeIcon({ type, className }: { type: TicketType; className?: string }) {
  const { icon: Icon, className: color } = TYPE_ICON[type];
  return <Icon className={cn("size-4 shrink-0", color, className)} aria-label={TYPE_META[type].label} />;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Deterministic avatar colour from the name. */
function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string | null | undefined;
  size?: "sm" | "md";
  className?: string;
}) {
  const dims = size === "sm" ? "size-5 text-[9px]" : "size-7 text-[11px]";
  if (!name) {
    return (
      <span
        className={cn(
          "border-muted-foreground/40 inline-flex shrink-0 items-center justify-center rounded-full border border-dashed",
          dims,
          className,
        )}
        aria-label="Unassigned"
        title="Unassigned"
      />
    );
  }
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", dims, className)}
      style={{ background: `oklch(0.62 0.15 ${hue(name)})` }}
      title={name}
    >
      {initials(name)}
    </span>
  );
}

export function LabelChip({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap">
      <span className="size-1.5 rounded-full" style={{ background: color }} />
      {name}
    </span>
  );
}

export function TicketKey({ value, className }: { value: string; className?: string }) {
  return <span className={cn("text-muted-foreground font-mono text-xs tabular-nums", className)}>{value}</span>;
}

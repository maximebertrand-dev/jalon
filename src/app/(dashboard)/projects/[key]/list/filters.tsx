"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/primitives";
import { PRIORITY_META, STATUS_META, TICKET_PRIORITIES, TICKET_STATUSES, TICKET_TYPES, TYPE_META } from "@/lib/tickets";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };

/** URL-driven filters: shareable links, back button friendly. */
export function TicketFilters({ people, labels, sprints }: { people: Option[]; labels: Option[]; sprints: Option[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };
  const active = ["q", "status", "priority", "type", "assignee", "label", "sprint"].some((k) => params.get(k));

  return (
    <div className={cn("mb-4 flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")}>
      <form
        className="relative w-full sm:w-64"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <input
          name="q"
          defaultValue={params.get("q") ?? ""}
          placeholder="Search title or number…"
          className="border-input bg-card focus-visible:border-primary focus-visible:ring-ring/30 h-9 w-full rounded-lg border pr-3 pl-9 text-sm shadow-xs outline-none focus-visible:ring-4"
        />
      </form>
      <Select
        aria-label="Status"
        value={params.get("status") ?? ""}
        onChange={(e) => set("status", e.target.value)}
        className="w-36"
      >
        <option value="">Open & done</option>
        {TICKET_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_META[s].label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Priority"
        value={params.get("priority") ?? ""}
        onChange={(e) => set("priority", e.target.value)}
        className="w-36"
      >
        <option value="">Any priority</option>
        {TICKET_PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {PRIORITY_META[p].label}
          </option>
        ))}
      </Select>
      <Select aria-label="Type" value={params.get("type") ?? ""} onChange={(e) => set("type", e.target.value)} className="w-32">
        <option value="">Any type</option>
        {TICKET_TYPES.map((t) => (
          <option key={t} value={t}>
            {TYPE_META[t].label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Assignee"
        value={params.get("assignee") ?? ""}
        onChange={(e) => set("assignee", e.target.value)}
        className="w-40"
      >
        <option value="">Anyone</option>
        <option value="me">Me</option>
        <option value="none">Unassigned</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      {labels.length > 0 && (
        <Select
          aria-label="Label"
          value={params.get("label") ?? ""}
          onChange={(e) => set("label", e.target.value)}
          className="w-36"
        >
          <option value="">Any label</option>
          {labels.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Select>
      )}
      {sprints.length > 0 && (
        <Select
          aria-label="Sprint"
          value={params.get("sprint") ?? ""}
          onChange={(e) => set("sprint", e.target.value)}
          className="w-40"
        >
          <option value="">Any sprint</option>
          <option value="none">Backlog (no sprint)</option>
          {sprints.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      )}
      {active && (
        <button
          type="button"
          onClick={() => start(() => router.replace(pathname, { scroll: false }))}
          className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm"
        >
          <X className="size-4" /> Clear
        </button>
      )}
    </div>
  );
}

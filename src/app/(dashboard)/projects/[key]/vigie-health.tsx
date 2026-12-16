import { Activity, ExternalLink } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { fetchVigieHealth } from "@/lib/vigie";

const TONE = {
  operational: { label: "All systems operational", dot: "bg-success", text: "text-success" },
  degraded: { label: "Partial outage", dot: "bg-warning", text: "text-warning" },
  outage: { label: "Major outage", dot: "bg-danger", text: "text-danger" },
  unknown: { label: "Status unknown", dot: "bg-muted-foreground", text: "text-muted-foreground" },
} as const;

const COMPONENT_DOT: Record<string, string> = { up: "bg-success", down: "bg-danger", paused: "bg-warning" };

/** Compact service status pulled live from Vigie, shown in the project header. */
export async function VigieHealthBadge({ baseUrl, slug }: { baseUrl: string; slug: string }) {
  const result = await fetchVigieHealth(baseUrl, slug);
  if (!result.ok) {
    return (
      <span
        className="text-muted-foreground inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs"
        title={result.error}
      >
        <Activity className="size-4" /> Vigie unreachable
      </span>
    );
  }
  const tone = TONE[result.health.status];
  return (
    <a
      href={result.health.pageUrl}
      target="_blank"
      rel="noreferrer"
      className="bg-card hover:bg-muted/60 inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm shadow-xs transition"
      title="Live status from Vigie"
    >
      <span className="relative flex size-2.5">
        <span className={cn("animate-ping-slow absolute inline-flex size-full rounded-full opacity-60", tone.dot)} />
        <span className={cn("relative inline-flex size-2.5 rounded-full", tone.dot)} />
      </span>
      <span className="hidden font-medium sm:inline">{tone.label}</span>
      <ExternalLink className="text-muted-foreground size-3.5" />
    </a>
  );
}

/** Detailed per-component view for the project settings page. */
export async function VigieHealthPanel({ baseUrl, slug }: { baseUrl: string; slug: string }) {
  const result = await fetchVigieHealth(baseUrl, slug);
  return (
    <Card>
      <CardHeader
        title="Service health"
        description={result.ok ? `Live from ${result.health.page.title}` : "Could not reach the Vigie status page"}
        action={
          result.ok && (
            <a
              href={result.health.pageUrl}
              target="_blank"
              rel="noreferrer"
              className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
            >
              Open <ExternalLink className="size-3.5" />
            </a>
          )
        }
      />
      <CardBody>
        {!result.ok ? (
          <p className="text-danger text-sm">{result.error}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {result.health.components.map((c) => (
              <li key={c.id} className="flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm">
                <span className={cn("size-2 rounded-full", COMPONENT_DOT[c.status] ?? "bg-muted-foreground")} />
                <span className="flex-1 truncate">{c.name}</span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {c.uptime90d === null ? "—" : `${c.uptime90d.toFixed(2)}%`}
                </span>
              </li>
            ))}
            {result.health.components.length === 0 && (
              <li className="text-muted-foreground text-sm">No components on this status page.</li>
            )}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

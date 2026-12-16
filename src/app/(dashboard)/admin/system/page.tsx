import { Database, Server } from "lucide-react";
import type { Metadata } from "next";
import { Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { APP_VERSION, env } from "@/lib/env";
import { isEmailConfigured } from "@/lib/mail";
import { getSystemInfo } from "@/lib/queries";

export const metadata: Metadata = { title: "System · Admin" };

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <CardBody className="grid gap-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4">
          <span className="text-muted-foreground">{k}</span>
          <span className="truncate font-mono text-xs">{v}</span>
        </div>
      ))}
    </CardBody>
  );
}

export default async function AdminSystemPage() {
  const { database } = await getSystemInfo();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Server className="size-4" /> Configuration
            </span>
          }
        />
        <Rows
          rows={[
            ["Version", APP_VERSION],
            ["Edition", env.JALON_EDITION],
            ["Public URL", env.JALON_PUBLIC_URL],
            ["Sign-up", env.allowSignup ? "open" : "closed"],
            ["Private fetch targets", env.blockPrivateTargets ? "blocked" : "allowed"],
            ["SMTP", isEmailConfigured() ? "configured" : "not configured"],
          ]}
        />
      </Card>
      <Card>
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Database className="size-4" /> Database
            </span>
          }
        />
        <Rows
          rows={[
            ["PostgreSQL", database.version],
            ["Size", database.size],
            ["Tickets stored", database.tickets.toLocaleString()],
          ]}
        />
      </Card>
    </div>
  );
}

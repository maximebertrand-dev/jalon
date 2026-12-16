import { Building2, FolderKanban, Plug, Ticket, TrendingUp, Users } from "lucide-react";
import type { Metadata } from "next";
import { StatCard } from "@/components/stat-card";
import { Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { getPlatformOverview } from "@/lib/queries";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminOverviewPage() {
  const { counts, signups } = await getPlatformOverview();
  const max = Math.max(1, ...signups.map((s) => s.count));
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Users" value={counts.users} icon={<Users />} />
        <StatCard label="Workspaces" value={counts.organizations} icon={<Building2 />} />
        <StatCard label="Projects" value={counts.projects} icon={<FolderKanban />} />
        <StatCard label="Tickets" value={counts.tickets.toLocaleString()} icon={<Ticket />} />
        <StatCard label="Tickets (7 days)" value={counts.ticketsWeek} icon={<TrendingUp />} tone="success" />
        <StatCard label="Vigie integrations" value={counts.integrations} icon={<Plug />} />
      </div>
      <Card>
        <CardHeader title="Sign-ups" description="Last 30 days" />
        <CardBody>
          <div className="flex h-40 items-end gap-1">
            {signups.map((s) => (
              <div key={s.day} className="group flex-1" title={`${s.day}: ${s.count}`}>
                <div
                  className="bg-primary/80 group-hover:bg-primary rounded-t transition"
                  style={{ height: `${Math.max(2, (s.count / max) * 160)}px` }}
                />
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

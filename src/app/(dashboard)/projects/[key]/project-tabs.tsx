"use client";

import { ChartGantt, ChartLine, Columns3, Grid2x2, List, Settings, Timer } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function ProjectTabs({ projectKey }: { projectKey: string }) {
  const pathname = usePathname();
  const base = `/projects/${projectKey}`;
  const tabs = [
    { href: base, label: "Board", icon: Columns3, active: pathname === base },
    { href: `${base}/list`, label: "List", icon: List, active: pathname.startsWith(`${base}/list`) },
    { href: `${base}/sprints`, label: "Sprints", icon: Timer, active: pathname.startsWith(`${base}/sprints`) },
    { href: `${base}/gantt`, label: "Gantt", icon: ChartGantt, active: pathname.startsWith(`${base}/gantt`) },
    { href: `${base}/agile`, label: "Agile", icon: ChartLine, active: pathname.startsWith(`${base}/agile`) },
    { href: `${base}/swot`, label: "SWOT", icon: Grid2x2, active: pathname.startsWith(`${base}/swot`) },
    { href: `${base}/settings`, label: "Settings", icon: Settings, active: pathname.startsWith(`${base}/settings`) },
  ];
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(
            "text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap transition",
            t.active && "border-primary text-foreground",
          )}
        >
          <t.icon className="size-4" /> {t.label}
        </Link>
      ))}
    </nav>
  );
}

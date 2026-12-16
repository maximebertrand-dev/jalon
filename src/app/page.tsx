import { ArrowRight, Columns3, Gauge, History, Keyboard, Radar, Server, Timer } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { PriorityIcon, StatusIcon } from "@/components/tickets";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/env";

const FEATURES = [
  { icon: Columns3, title: "Board & list", text: "Drag cards across a Kanban board, or slice tickets with shareable filters." },
  { icon: Timer, title: "Sprints", text: "Time-boxed iterations with points, progress and automatic carry-over." },
  {
    icon: Radar,
    title: "Vigie built in",
    text: "Outages become incident tickets, updates become comments, recoveries close them.",
  },
  { icon: History, title: "Full history", text: "Every change is tracked, next to Markdown comments, on one timeline." },
  { icon: Keyboard, title: "Keyboard first", text: "⌘K to jump anywhere — type WEB-42 to open a ticket instantly." },
  { icon: Server, title: "Runs anywhere", text: "Our cloud, or your servers with Docker, Podman or Kubernetes." },
];

const PREVIEW = [
  { col: "To do", items: [{ k: "WEB-31", t: "Update pricing page copy", p: "medium" as const }] },
  {
    col: "In progress",
    items: [
      { k: "API-12", t: "API is down — 502 on /orders", p: "urgent" as const },
      { k: "WEB-28", t: "Dark mode for checkout", p: "high" as const },
    ],
  },
  { col: "Done", items: [{ k: "WEB-27", t: "Fix login redirect loop", p: "low" as const }] },
];

export default async function LandingPage() {
  // Self-hosted instances have no marketing site.
  if (!env.isSaas) redirect("/dashboard");
  const signedIn = Boolean(await getSession());

  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className="bg-background/70 sticky top-0 z-40 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Logo />
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="hidden sm:inline-flex" />
            {signedIn ? (
              <Button asChild size="sm">
                <Link href="/dashboard">
                  Open Jalon <ArrowRight />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/signup">Start free</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="relative">
        <div className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
        <div className="absolute top-0 left-1/2 -z-10 h-[420px] w-[900px] -translate-x-1/2 rounded-full bg-sky-500/15 blur-[120px]" />
        <div className="mx-auto max-w-6xl px-4 pt-20 pb-16 text-center sm:px-6 lg:pt-28">
          <h1 className="mx-auto max-w-3xl text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
            Project management that{" "}
            <span className="to-primary bg-gradient-to-r from-sky-500 bg-clip-text text-transparent">stays out of your way</span>.
          </h1>
          <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-lg text-pretty">
            Tickets, boards and sprints — just what a team needs to ship. Connected to Vigie, so production incidents land in your
            backlog the second they happen.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/signup">
                Get started free <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 pb-24 sm:px-6">
          <div className="bg-card/80 grid gap-3 rounded-2xl border p-4 shadow-2xl backdrop-blur sm:grid-cols-3">
            {PREVIEW.map((c, ci) => (
              <div key={c.col} className="bg-muted/50 rounded-xl p-3">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <StatusIcon status={(["todo", "in_progress", "done"] as const)[ci]} /> {c.col}
                </div>
                <div className="grid gap-2">
                  {c.items.map((i) => (
                    <div key={i.k} className="bg-card rounded-lg border p-3 text-left text-sm shadow-xs">
                      <div className="text-muted-foreground mb-1 flex items-center justify-between font-mono text-xs">
                        {i.k}
                        <PriorityIcon priority={i.p} />
                      </div>
                      {i.t}
                      {i.k === "API-12" && (
                        <span className="mt-2 inline-flex items-center gap-1 rounded bg-orange-500/10 px-1.5 text-[10px] font-medium text-orange-600">
                          <Radar className="size-3" /> Vigie
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-muted/30 border-t py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">The essentials, done well.</h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-card shadow-soft rounded-2xl border p-6">
                <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-xl">
                  <f.icon className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="text-muted-foreground mt-1.5 text-sm">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t py-10">
        <div className="text-muted-foreground mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm sm:flex-row sm:px-6">
          <Logo />
          <p className="inline-flex items-center gap-1.5">
            <Gauge className="size-4" /> Part of the Vigie ecosystem
          </p>
        </div>
      </footer>
    </div>
  );
}

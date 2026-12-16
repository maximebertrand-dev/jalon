import Link from "next/link";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="relative hidden overflow-hidden border-r bg-[linear-gradient(140deg,oklch(0.32_0.13_275),oklch(0.2_0.08_290))] p-12 text-white lg:flex lg:flex-col">
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)] opacity-20" />
        <Link href="/" className="relative">
          <Logo className="text-white" />
        </Link>
        <div className="relative mt-auto max-w-md">
          <p className="text-3xl leading-tight font-semibold tracking-tight">Plan less. Ship more.</p>
          <p className="mt-4 text-white/70">
            Tickets, boards and sprints without the bloat — with production incidents from Vigie landing straight in your backlog.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4 text-sm">
            {[
              ["⌘K", "Jump anywhere"],
              ["0", "Config to start"],
              ["Vigie", "Integrated"],
            ].map(([value, label]) => (
              <div key={label} className="rounded-xl border border-white/15 bg-white/5 p-4 backdrop-blur">
                <div className="text-xl font-semibold">{value}</div>
                <div className="text-white/60">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </aside>
      <main className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:invisible">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <div className="animate-slide-up mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</div>
      </main>
    </div>
  );
}

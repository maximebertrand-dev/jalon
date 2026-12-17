"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import {
  Check,
  ChevronsUpDown,
  Fingerprint,
  FolderKanban,
  Inbox,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  ScrollText,
  Search,
  Settings,
  Shield,
  Ticket,
  User,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { logoutAction, switchOrganizationAction } from "@/actions/auth";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { Kbd } from "@/components/ui/primitives";
import { parseTicketRef } from "@/lib/tickets";
import { cn } from "@/lib/utils";
import { initials } from "./tickets";

type Org = { id: string; name: string; role: string };
type ProjectLink = { key: string; name: string; color: string; open: number };
type ShellProps = {
  user: { name: string; email: string; isPlatformAdmin: boolean };
  org: Org;
  orgs: Org[];
  projects: ProjectLink[];
  myOpen: number;
  children: ReactNode;
};

const SETTINGS_NAV = [
  { href: "/settings", label: "General", icon: Settings },
  { href: "/settings/members", label: "Members", icon: Users },
  { href: "/settings/sso", label: "Single sign-on", icon: Fingerprint },
  { href: "/settings/api-keys", label: "API keys", icon: KeyRound },
  { href: "/settings/audit-log", label: "Audit log", icon: ScrollText },
];

function useActive(href: string, exact = false) {
  const pathname = usePathname();
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  href,
  label,
  icon: Icon,
  badge,
  exact,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: typeof Inbox;
  badge?: number;
  exact?: boolean;
  onNavigate?: () => void;
}) {
  const active = useActive(href, exact);
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "group text-muted-foreground hover:bg-muted hover:text-foreground flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
        active && "bg-card text-foreground shadow-soft ring-border ring-1",
      )}
    >
      <Icon className={cn("size-4", active && "text-primary")} />
      <span className="flex-1 truncate">{label}</span>
      {badge ? <span className="text-muted-foreground text-xs tabular-nums">{badge}</span> : null}
    </Link>
  );
}

function ProjectNavLink({ project, onNavigate }: { project: ProjectLink; onNavigate?: () => void }) {
  const active = useActive(`/projects/${project.key}`);
  return (
    <Link
      href={`/projects/${project.key}`}
      onClick={onNavigate}
      className={cn(
        "text-muted-foreground hover:bg-muted hover:text-foreground flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors",
        active && "bg-card text-foreground shadow-soft ring-border font-medium ring-1",
      )}
    >
      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: project.color }} />
      <span className="flex-1 truncate">{project.name}</span>
      <span className="text-muted-foreground/80 font-mono text-[10px]">{project.key}</span>
    </Link>
  );
}

function OrgSwitcher({ org, orgs }: { org: Org; orgs: Org[] }) {
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="bg-card hover:bg-muted/60 flex w-full items-center gap-2.5 rounded-lg border p-2 text-left shadow-xs transition">
        <span className="to-primary flex size-8 items-center justify-center rounded-md bg-gradient-to-br from-sky-500 text-xs font-semibold text-white">
          {initials(org.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{org.name}</span>
          <span className="text-muted-foreground block text-xs capitalize">{org.role}</span>
        </span>
        <ChevronsUpDown className={cn("text-muted-foreground size-4", pending && "animate-pulse")} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {orgs.map((o) => (
          <DropdownMenuItem key={o.id} onSelect={() => start(() => switchOrganizationAction(o.id))}>
            <span className="bg-muted flex size-5 items-center justify-center rounded text-[10px] font-semibold">
              {initials(o.name)}
            </span>
            <span className="flex-1 truncate">{o.name}</span>
            {o.id === org.id && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding">
            <Plus /> New workspace
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ user }: { user: ShellProps["user"] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="hover:bg-muted flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition">
        <span className="bg-accent text-accent-foreground flex size-8 items-center justify-center rounded-full text-xs font-semibold">
          {initials(user.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{user.name}</span>
          <span className="text-muted-foreground block truncate text-xs">{user.email}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-60">
        <div className="flex items-center justify-between px-2.5 py-1.5">
          <span className="text-muted-foreground text-xs">Theme</span>
          <ThemeToggle />
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account">
            <User /> Account
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => logoutAction()} className="text-danger">
          <LogOut className="!text-danger" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarContent({ props, onNavigate }: { props: ShellProps; onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-3">
      <Link href="/dashboard" className="px-2 pt-1" onClick={onNavigate}>
        <Logo />
      </Link>
      <OrgSwitcher org={props.org} orgs={props.orgs} />
      <nav className="grid gap-0.5">
        <NavLink href="/dashboard" label="My work" icon={Inbox} badge={props.myOpen} onNavigate={onNavigate} />
        <NavLink href="/projects" label="All projects" icon={FolderKanban} exact onNavigate={onNavigate} />
      </nav>
      <div>
        <div className="mb-1.5 flex items-center justify-between px-2.5">
          <p className="text-muted-foreground/80 text-[11px] font-semibold tracking-wider uppercase">Projects</p>
          <Link
            href="/projects/new"
            onClick={onNavigate}
            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded p-0.5"
            aria-label="New project"
          >
            <Plus className="size-3.5" />
          </Link>
        </div>
        <nav className="grid gap-0.5">
          {props.projects.length === 0 && <p className="text-muted-foreground px-2.5 text-xs">No project yet</p>}
          {props.projects.map((p) => (
            <ProjectNavLink key={p.key} project={p} onNavigate={onNavigate} />
          ))}
        </nav>
      </div>
      <div>
        <p className="text-muted-foreground/80 mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider uppercase">Workspace</p>
        <nav className="grid gap-0.5">
          {SETTINGS_NAV.map((item) => (
            <NavLink key={item.href} {...item} exact={item.href === "/settings"} onNavigate={onNavigate} />
          ))}
          {props.user.isPlatformAdmin && <NavLink href="/admin" label="Admin console" icon={Shield} onNavigate={onNavigate} />}
        </nav>
      </div>
      <div className="mt-auto">
        <UserMenu user={props.user} />
      </div>
    </div>
  );
}

function CommandMenu({ projects, isPlatformAdmin }: { projects: ProjectLink[]; isPlatformAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };
  const ref = parseTicketRef(query);
  const item = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm data-[selected=true]:bg-muted";
  const group =
    "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-card text-muted-foreground hover:bg-muted/60 flex h-9 w-full max-w-xs items-center gap-2 rounded-lg border px-3 text-sm shadow-xs transition"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Search or jump to…</span>
        <Kbd>⌘K</Kbd>
      </button>
      <Command.Dialog
        open={open}
        onOpenChange={setOpen}
        label="Command menu"
        overlayClassName="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] animate-fade-in"
        contentClassName="fixed top-[18%] left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-xl border bg-card shadow-2xl animate-slide-up"
      >
        <DialogPrimitive.Title className="sr-only">Command menu</DialogPrimitive.Title>
        <div className="flex items-center gap-2 border-b px-4">
          <Search className="text-muted-foreground size-4" />
          <Command.Input
            value={query}
            onValueChange={setQuery}
            placeholder="Type a command, a project or a ticket key (WEB-12)…"
            className="placeholder:text-muted-foreground h-12 flex-1 bg-transparent text-sm outline-none"
          />
        </div>
        <Command.List className="max-h-80 overflow-y-auto p-2">
          <Command.Empty className="text-muted-foreground py-8 text-center text-sm">No results.</Command.Empty>
          {ref && (
            <Command.Group heading="Ticket" className={group} forceMount>
              <Command.Item
                value={`open ${query}`}
                onSelect={() => go(`/projects/${ref.key}/tickets/${ref.number}`)}
                className={item}
                forceMount
              >
                <Ticket className="text-muted-foreground size-4" /> Open {ref.key}-{ref.number}
              </Command.Item>
            </Command.Group>
          )}
          <Command.Group heading="Create" className={group}>
            {projects.map((p) => (
              <Command.Item
                key={`new-${p.key}`}
                value={`new ticket ${p.name} ${p.key}`}
                onSelect={() => go(`/projects/${p.key}/new`)}
                className={item}
              >
                <Plus className="text-muted-foreground size-4" /> New ticket in {p.name}
              </Command.Item>
            ))}
            <Command.Item value="new project" onSelect={() => go("/projects/new")} className={item}>
              <FolderKanban className="text-muted-foreground size-4" /> New project
            </Command.Item>
          </Command.Group>
          <Command.Group heading="Projects" className={group}>
            {projects.map((p) => (
              <Command.Item
                key={p.key}
                value={`board ${p.name} ${p.key}`}
                onSelect={() => go(`/projects/${p.key}`)}
                className={item}
              >
                <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} /> {p.name}
                <span className="text-muted-foreground ml-auto font-mono text-xs">{p.key}</span>
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading="Navigate" className={group}>
            {[
              { href: "/dashboard", label: "My work", icon: Inbox },
              ...SETTINGS_NAV,
              { href: "/account", label: "Account", icon: User },
              ...(isPlatformAdmin ? [{ href: "/admin", label: "Admin console", icon: Shield }] : []),
            ].map(({ href, label, icon: Icon }) => (
              <Command.Item key={href} value={`go ${label}`} onSelect={() => go(href)} className={item}>
                <Icon className="text-muted-foreground size-4" /> {label}
              </Command.Item>
            ))}
          </Command.Group>
        </Command.List>
      </Command.Dialog>
    </>
  );
}

export function AppShell(props: ShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className="bg-muted/40 dark:bg-background min-h-dvh">
      <aside className="bg-muted/30 dark:bg-muted/20 fixed inset-y-0 left-0 hidden w-64 border-r lg:block">
        <SidebarContent props={props} />
      </aside>
      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="animate-fade-in fixed inset-0 z-40 bg-black/40 lg:hidden" />
          <DialogPrimitive.Content className="bg-background animate-slide-up fixed inset-y-0 left-0 z-50 w-72 border-r shadow-2xl lg:hidden">
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <SidebarContent props={props} onNavigate={() => setMobileOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <div className="lg:pl-64">
        <header className="bg-background/80 sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="text-muted-foreground hover:bg-muted rounded-md p-1.5 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="size-5" />
          </button>
          <CommandMenu projects={props.projects} isPlatformAdmin={props.user.isPlatformAdmin} />
        </header>
        <main className="animate-fade-in mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-6">{props.children}</main>
      </div>
    </div>
  );
}

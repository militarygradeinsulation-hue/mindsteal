import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  LayoutGrid, ScanLine, Users, Building2, ChartNoAxesCombined, CalendarCheck, MessageSquareText, Theater, Database,
  FileText, Plug, Settings, Search, Menu, X, Network, ShieldCheck, Command as CmdIcon, Inbox, BookOpen, FilePenLine, Mail,
  PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useStore, hydrateStore, useCloudSyncStatus } from "@/lib/mindprint/store";
import { WorkspaceNetworkProvider, WorkspaceNetworkLauncher } from "./workspace-network";
import { ExplainProvider } from "./kit";
import { cn } from "@/lib/utils";
import { ReportViewBell } from "./report-view-bell";
import { checkUnlocked } from "@/lib/gate.functions";

export const NAV = [
  { to: "/overview", label: "Overview", icon: LayoutGrid },
  { to: "/council", label: "Intelligence Council", icon: Users },
  { to: "/scan", label: "New Scan", icon: ScanLine },
  { to: "/mindprints", label: "Mindprints", icon: Users },
  { to: "/leads", label: "Public Leads", icon: Inbox },
  { to: "/campaigns", label: "Campaign Studio", icon: Mail },
  { to: "/accounts", label: "Accounts", icon: Building2 },
  { to: "/companies", label: "Company Mindprint", icon: Building2 },
  { to: "/compare", label: "Visual Intelligence", icon: ChartNoAxesCombined },
  { to: "/prep", label: "Meeting Prep", icon: CalendarCheck },
  { to: "/messages", label: "Message Lab", icon: MessageSquareText },
  { to: "/reply", label: "Reply in My Voice", icon: MessageSquareText },
  { to: "/resume-studio", label: "Resume Style Studio", icon: FilePenLine },
  { to: "/simulator", label: "Simulator", icon: Theater },
  { to: "/evidence", label: "Evidence", icon: Database },
  { to: "/map", label: "Relationship Map", icon: Network },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/golden-library", label: "Golden Report Library", icon: BookOpen },
  { to: "/integrations", label: "Integrations", icon: Plug },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function Logo({ small }: { small?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <svg viewBox="0 0 24 24" className={small ? "h-5 w-5" : "h-6 w-6"} aria-hidden>
        <rect x="1" y="1" width="22" height="22" fill="none" stroke="var(--fg)" strokeWidth="1.5" />
        <path d="M5 17V7l7 6 7-6v10" fill="none" stroke="var(--fg)" strokeWidth="1.5" />
      </svg>
      <span className="leading-none">
        <span className="block font-display text-base tracking-[0.08em]">MINDPRINT</span>
        {!small && <span className="block font-mono text-[9px] tracking-[0.2em] text-fg-dim">BY AETHERIS</span>}
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  // Desktop side panel can be hidden for more room; the choice stays on this device.
  const [navHidden, setNavHidden] = useState(false);
  useEffect(() => { try { setNavHidden(localStorage.getItem("mp-nav-hidden") === "1"); } catch { /* storage blocked */ } }, []);
  const toggleNav = (v: boolean) => { setNavHidden(v); try { localStorage.setItem("mp-nav-hidden", v ? "1" : "0"); } catch { /* storage blocked */ } };
  const [isOwner, setIsOwner] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const settings = useStore((s) => s.settings);
  const cloud = useCloudSyncStatus();
  const profileId = /^\/mindprints\/([^/]+)\/?$/.exec(path)?.[1];

  useEffect(() => { hydrateStore(); }, []);
  useEffect(() => { void checkUnlocked().then(result => setIsOwner(result.user === "owner")).catch(() => setIsOwner(false)); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);
  useEffect(() => setMobile(false), [path]);

  const nav = (
    <nav className="flex flex-col gap-0.5 px-3" aria-label="Main">
      {NAV.filter(n => n.to !== "/campaigns" || isOwner).map((n) => {
        const active = path === n.to || path.startsWith(n.to + "/");
        return (
          <Link key={n.to} to={n.to} aria-current={active?"page":undefined} className={cn("flex items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-[13px] transition-colors", active ? "border-white bg-white text-black" : "text-fg-muted hover:border-white hover:bg-panel-2 hover:text-white")}>
            <n.icon className="h-4 w-4" strokeWidth={1.5} />{n.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <WorkspaceNetworkProvider isOwner={isOwner}><ExplainProvider>
      <div className="mp-shell min-h-screen bg-background">
        <aside className={cn("fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-white/70 bg-black no-print", !navHidden && "lg:flex")}>
          <div className="flex items-center justify-between py-5 pl-6 pr-3"><Logo /><button type="button" onClick={() => toggleNav(true)} aria-label="Hide side panel" title="Hide side panel" className="grid size-8 place-items-center rounded-md text-fg-muted hover:bg-panel-2 hover:text-white"><PanelLeftClose className="h-4 w-4" /></button></div>
          <div className="ms-stencil-rule mx-6 mb-4" />
          <div className="flex-1 overflow-y-auto">{nav}</div>
          <div className="border-t border-line p-4 text-xs text-fg-dim">
            <Link to="/methodology" className="mb-2 flex items-center gap-2 hover:text-amber"><ShieldCheck className="h-3.5 w-3.5" />Methodology & guardrails</Link>
            <div className="font-mono">{settings.workspace}</div>
            <div>{settings.userName} · {settings.role}</div>
          </div>
        </aside>

        {mobile && (
          <div className="fixed inset-0 z-40 overflow-y-auto bg-background/95 lg:hidden">
            <div className="flex items-center justify-between px-5 py-4"><Logo small /><button aria-label="Close menu" onClick={() => setMobile(false)}><X className="h-5 w-5" /></button></div>
            {nav}
          </div>
        )}

        <div className={cn(!navHidden && "lg:pl-60")}>
          <header className="ms-app-header sticky top-0 z-20 flex min-w-0 items-center gap-3 border-b border-white/70 bg-black/95 px-4 py-3 backdrop-blur-md md:px-8 no-print">
            <button className="lg:hidden" aria-label="Open menu" onClick={() => setMobile(true)}><Menu className="h-5 w-5" /></button>
            {navHidden && <button type="button" className="hidden size-8 shrink-0 place-items-center rounded-md text-fg-muted hover:bg-panel-2 hover:text-white lg:grid" aria-label="Show side panel" title="Show side panel" onClick={() => toggleNav(false)}><PanelLeftOpen className="h-5 w-5" /></button>}
            <div className={cn(!navHidden && "lg:hidden")}><Logo small /></div>
            <button onClick={() => setOpen(true)} className="ms-app-search ms-field ml-auto flex min-w-0 w-full max-w-md items-center gap-2 px-3 py-1.5 text-sm text-fg-muted hover:border-amber/50 md:ml-0">
              <Search className="h-4 w-4 shrink-0" /><span className="truncate">Search people, companies, signals…</span>
              <kbd className="ml-auto hidden items-center gap-0.5 rounded-sm border border-line px-1.5 font-mono text-[10px] md:flex"><CmdIcon className="h-3 w-3" />K</kbd>
            </button>
            <WorkspaceNetworkLauncher />
            <Link to="/settings" className={cn("shrink-0 flex items-center gap-1 text-[11px] font-mono",cloud.phase==="saved"?"text-emerald-400":cloud.phase==="error"?"text-red-400":"text-amber")} title="Open cloud sync status" aria-label={"Cloud sync: "+cloud.phase}><span className="size-2 rounded-full bg-current"/><span className="hidden xl:inline">{cloud.phase==="saved"?"Cloud saved":cloud.phase==="error"?"Cloud issue":cloud.phase==="saving"?"Saving":cloud.phase==="connecting"?"Cloud check":"Cloud pending"}</span></Link>
            <ReportViewBell />
            <Link to="/council" className="ms-action shrink-0 px-2 py-1.5 text-xs sm:px-3" aria-label="Open Intelligence Council"><Users className="size-4" /><span className="ml-1 hidden sm:inline sm:ml-2">Council</span></Link>
            {profileId && <Link to="/compare" search={{ ids: profileId }} className="ms-action shrink-0 px-3 py-1.5" aria-label="Visualize this Mindprint" title="Visualize this Mindprint"><ChartNoAxesCombined className="size-4" /><span className="ml-2 hidden sm:inline">Visualize</span></Link>}
            <Link to="/scan" className="ms-action ms-action-primary ml-auto hidden px-3 py-1.5 md:inline-flex">New Mindprint</Link>
          </header>
          <main className="ms-app-main mx-auto w-full max-w-[1400px] min-w-0 px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
        <Palette open={open} setOpen={setOpen} isOwner={isOwner} />
      </div>
    </ExplainProvider></WorkspaceNetworkProvider>
  );
}

function Palette({ open, setOpen, isOwner }: { open: boolean; setOpen: (b: boolean) => void; isOwner: boolean }) {
  const navigate = useNavigate();
  const mps = useStore((s) => s.mindprints);
  const go = (fn: () => void) => { setOpen(false); fn(); };
  const companies = Array.from(new Set(mps.map((m) => m.subject.company)));
  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Type a command or search…" />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => go(() => navigate({ to: "/council" }))}>Intelligence Council / Brainstorm</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/scan" }))}>New Mindprint</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/compare" }))}>Visual Intelligence / Compare</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/prep" }))}>Meeting Prep</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/messages" }))}>Message Lab</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/resume-studio" }))}>Resume Style Studio</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/simulator" }))}>Simulator</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/evidence" }))}>Search Evidence</CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/golden-library" }))}>Golden Report Library</CommandItem>
          {isOwner && <CommandItem onSelect={() => go(() => navigate({ to: "/campaigns" }))}>Campaign Studio / Free Intelligence Outreach</CommandItem>}
          <CommandItem onSelect={() => go(() => navigate({ to: "/search" }))}>Natural-language search</CommandItem>
        </CommandGroup>
        <CommandGroup heading="People">
          {mps.map((m) => <CommandItem key={m.id} value={`${m.subject.name} ${m.subject.company}`} onSelect={() => go(() => navigate({ to: "/mindprints/$id", params: { id: m.id } }))}>{m.subject.name} <span className="ml-2 text-fg-dim">{m.subject.company}</span></CommandItem>)}
        </CommandGroup>
        <CommandGroup heading="Companies">
          {companies.map((c) => <CommandItem key={c} onSelect={() => go(() => navigate({ to: "/accounts/$name", params: { name: c } }))}>{c}</CommandItem>)}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

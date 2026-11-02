from pathlib import Path

def change(path, old, new):
    p = Path(path)
    s = p.read_text()
    count = s.count(old)
    if count != 1:
        raise RuntimeError(f'{path}: expected one patch anchor, found {count}: {old[:70]}')
    p.write_text(s.replace(old, new))

def add(path, content):
    p = Path(path)
    if p.exists():
        raise RuntimeError(f'New file already exists: {path}')
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content)

p = 'src/components/mp/person-assistant.tsx'
change(p,
    'export function PersonAssistant({ mp }: { mp: Mindprint }) {\n  const [open, setOpen] = useState(false);',
    '''export function PersonAssistant({ mp, embedded = false, defaultCouncil = false, allowSubjectLens = true }: {
  mp: Mindprint; embedded?: boolean; defaultCouncil?: boolean; allowSubjectLens?: boolean;
}) {
  const [open, setOpen] = useState(embedded);''')
change(p,
    'return <div className="no-print fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">',
    'return <div className={embedded ? "no-print flex h-full min-h-0 min-w-0 flex-col" : "no-print fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6"}>')
change(p,
    '{open && <section className="mb-3 flex h-[min(760px,calc(100dvh-110px))] w-[min(490px,calc(100vw-32px))] flex-col overflow-hidden rounded-md border border-line-strong bg-panel shadow-2xl" aria-label={`Ask about ${mp.subject.name}`}>',
    '{open && <section className={embedded ? "flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-line-strong bg-panel" : "mb-3 flex h-[min(760px,calc(100dvh-110px))] w-[min(490px,calc(100vw-32px))] flex-col overflow-hidden rounded-md border border-line-strong bg-panel shadow-2xl"} aria-label={embedded ? "Intelligence Council conversation" : `Ask about ${mp.subject.name}`}>')
change(p,
    'MINDPRINT / Analyst</div>',
    '{embedded ? "MINDPRINT / Intelligence Council" : "MINDPRINT / Analyst"}</div>')
change(p,
    '<Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close assistant"><X className="size-4" /></Button>',
    '{!embedded && <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close assistant"><X className="size-4" /></Button>}')
change(p,
    'close={() => setOpen(false)}>',
    'close={() => embedded ? window.location.reload() : setOpen(false)}>')
change(p,
    '<Chat key={`${userId ?? "local"}:${mp.id}`} mp={mp} initial={initial} />',
    '<Chat key={`${userId ?? "local"}:${mp.id}`} mp={mp} initial={initial} defaultCouncil={defaultCouncil} allowSubjectLens={allowSubjectLens} />')
change(p,
    '<Button className="ml-auto flex h-12 items-center gap-2 rounded-sm border border-amber bg-amber px-4 text-primary-foreground shadow-lg hover:bg-gold-2"',
    '{!embedded && <Button className="ml-auto flex h-12 items-center gap-2 rounded-sm border border-amber bg-amber px-4 text-primary-foreground shadow-lg hover:bg-gold-2"')
change(p,
    '<span className="font-mono text-xs uppercase">Ask MINDPRINT</span></Button>',
    '<span className="font-mono text-xs uppercase">Ask MINDPRINT</span></Button>}')
change(p,
    'function Chat({ mp, initial }: { mp: Mindprint; initial: UIMessage[] }) {',
    'function Chat({ mp, initial, defaultCouncil = false, allowSubjectLens = true }: { mp: Mindprint; initial: UIMessage[]; defaultCouncil?: boolean; allowSubjectLens?: boolean }) {')
change(p,
    'const [councilOpen, setCouncilOpen] = useState(false);',
    'const [councilOpen, setCouncilOpen] = useState(defaultCouncil);')
change(p,
    '<button type="button" role="switch" aria-checked={mindset === "subject"} onClick={() => setMindset(v => v === "joseph" ? "subject" : "joseph")}',
    '<button type="button" role="switch" disabled={!allowSubjectLens} aria-checked={mindset === "subject"} onClick={() => setMindset(v => v === "joseph" ? "subject" : "joseph")}')

p = 'src/components/mp/shell.tsx'
change(p,
    '  { to: "/overview", label: "Overview", icon: LayoutGrid },',
    '  { to: "/overview", label: "Overview", icon: LayoutGrid },\n  { to: "/council", label: "Intelligence Council", icon: Users },')
change(p,
    '            {profileId && <Link to="/compare"',
    '            <Link to="/council" className="ms-action shrink-0 px-2 py-1.5 text-xs sm:px-3" aria-label="Open Intelligence Council"><Users className="size-4" /><span className="ml-1 sm:ml-2">Council</span></Link>\n            {profileId && <Link to="/compare"')
change(p,
    '          <CommandItem onSelect={() => go(() => navigate({ to: "/scan" }))}>New Mindprint</CommandItem>',
    '          <CommandItem onSelect={() => go(() => navigate({ to: "/council" }))}>Intelligence Council / Brainstorm</CommandItem>\n          <CommandItem onSelect={() => go(() => navigate({ to: "/scan" }))}>New Mindprint</CommandItem>')

p = 'src/routes/_app.overview.tsx'
change(p,
    '      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">',
    '''      <Link to="/council" className="mb-6 flex min-w-0 flex-col gap-2 rounded-lg border border-amber/60 bg-amber/5 p-5 hover:bg-amber/10 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><h2 className="text-lg font-semibold text-foreground">Intelligence Council</h2><p className="mt-1 text-sm text-fg-muted">Bring an idea. Choose up to five specialists or saved people and brainstorm together.</p></div>
        <span className="shrink-0 text-sm font-semibold text-amber">Open Intelligence Council &rarr;</span>
      </Link>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">''')

p = 'src/routes/index.tsx'
change(p,
    '              <Link to="/methodology" onClick={() => navigationRef.current?.removeAttribute("open")}',
    '              <Link to="/council" onClick={() => navigationRef.current?.removeAttribute("open")} className="block px-4 py-3 text-[#e2a277] hover:bg-[#171717] hover:text-white">Intelligence Council</Link>\n              <Link to="/methodology" onClick={() => navigationRef.current?.removeAttribute("open")}')
change(p,
    '      <main className="mx-auto max-w-[1240px] border-x border-[color:var(--accent-border)]">\n        <PublicScanFunnel />',
    '''      <main className="mx-auto max-w-[1240px] border-x border-[color:var(--accent-border)]">
        <Link to="/council" className="flex min-w-0 items-center justify-between gap-3 border-b border-[color:var(--accent-border)] bg-[#17110d] px-4 py-4 text-white hover:bg-[#24180f] md:px-8">
          <span className="min-w-0"><span className="block font-semibold text-[#e2a277]">Intelligence Council</span><span className="mt-1 block text-xs text-white/75">Brainstorm with up to five perspectives. Open your private workspace.</span></span>
          <ArrowRight size={20} className="shrink-0 text-[#e2a277]" aria-hidden="true" />
        </Link>
        <PublicScanFunnel />''')

add('src/lib/mindprint/council-workspace.ts', '''import type { Mindprint } from "./types";

/** A conversation container, NOT a scanned person. Never insert it in the Mindprint library. */
export function createCouncilWorkspace(id: string): Mindprint {
  if (!/^council_[a-z0-9-]{8,90}$/i.test(id)) throw new Error("Invalid council conversation ID.");
  return {
    id,
    subject: { name: "Your business idea", headline: "User-directed brainstorming, not a person scan", role: "", company: "" },
    goal: "Understand", depth: "Quick Scan", sources: [], evidence: [],
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    demo: false, favorite: false, pinned: false, tags: [],
    stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
  };
}
''')
add('src/components/mp/council-workspace.tsx', '''import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PersonAssistant } from "./person-assistant";
import { createCouncilWorkspace } from "@/lib/mindprint/council-workspace";
import type { Mindprint } from "@/lib/mindprint/types";

export function CouncilWorkspace() {
  const [room, setRoom] = useState<Mindprint | null>(null);
  useEffect(() => {
    // A fresh ID prevents generic-room local history from crossing workspace owners.
    // This container is never added to the saved profile library or passed off as evidence.
    setRoom(createCouncilWorkspace("council_" + crypto.randomUUID()));
  }, []);

  return <div className="min-w-0 space-y-4" data-testid="intelligence-council-workspace">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-mono text-xs uppercase tracking-widest text-amber">MINDPRINT / Brainstorm</p>
        <h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold text-foreground"><Users className="size-6 shrink-0 text-amber" />Intelligence Council</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-fg-muted">Choose up to five AI specialists or people from your saved Mindprints. Describe your idea in the chat. No report needs to be open.</p>
      </div>
      <Link to="/scan" className="shrink-0 border border-line px-3 py-2 text-xs text-amber hover:border-amber">Scan another person</Link>
    </div>
    <p className="text-xs leading-5 text-fg-muted">Joseph is the default thinking lens. Real-person perspectives are evidence-based simulations, not those people's participation, private thoughts or endorsement.</p>
    <div className="h-[calc(100dvh-270px)] min-h-[520px] min-w-0 sm:min-h-[560px]">
      {room ? <PersonAssistant key={room.id} mp={room} embedded defaultCouncil allowSubjectLens={false} />
        : <div role="status" className="p-6 text-sm text-fg-muted">Opening Intelligence Council...</div>}
    </div>
    <p className="text-[11px] text-fg-dim">This page starts a fresh brainstorming room when opened. Saved-person chat history remains available in each person's Ask MINDPRINT panel.</p>
  </div>;
}
''')
add('src/routes/_app.council.tsx', '''import { createFileRoute } from "@tanstack/react-router";
import { CouncilWorkspace } from "@/components/mp/council-workspace";

/** Inherits the private workspace gate from /_app; never a public evidence endpoint. */
export const Route = createFileRoute("/_app/council")({
  head: () => ({ meta: [
    { title: "Intelligence Council | Mindprint by Aetheris" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
  ] }),
  component: CouncilWorkspace,
});
''')
add('tests/council-entrypoint.test.ts', '''import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCouncilWorkspace } from "../src/lib/mindprint/council-workspace";
const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("Intelligence Council is reachable without finding a report bot", () => {
  it("has a first-class private route and menu entry", () => {
    expect(source("src/routes/_app.council.tsx")).toContain('createFileRoute("/_app/council")');
    expect(source("src/routes/_app.tsx")).toContain("checkUnlocked");
    expect(source("src/components/mp/shell.tsx")).toContain('{ to: "/council", label: "Intelligence Council"');
    expect(source("src/components/mp/shell.tsx")).toContain('aria-label="Open Intelligence Council"');
  });
  it("is exposed on both the homepage and overview", () => {
    for (const file of ["src/routes/index.tsx", "src/routes/_app.overview.tsx"]) {
      expect(source(file)).toContain('to="/council"');
      expect(source(file)).toContain("Intelligence Council");
    }
  });
  it("opens the real existing council chat inline and enabled", () => {
    expect(source("src/components/mp/council-workspace.tsx")).toContain("embedded defaultCouncil allowSubjectLens={false}");
    const chat = source("src/components/mp/person-assistant.tsx");
    expect(chat).toContain("useState(embedded)");
    expect(chat).toContain("useState(defaultCouncil)");
    expect(chat).toContain('api: "/api/mindprint-chat"');
    expect(chat).toContain("councilPersonIds:");
  });
  it("does not invent a scanned person's source material", () => {
    const room = createCouncilWorkspace("council_12345678-1234-1234-1234-123456789012");
    expect(room.evidence).toEqual([]);
    expect(room.sources).toEqual([]);
    expect(room.subject.role).toBe("");
    expect(room.subject.name).toBe("Your business idea");
    expect(() => createCouncilWorkspace("someone-elses-profile")).toThrow();
  });
  it("uses distinct IDs instead of sharing a generic local-history key", () => {
    expect(source("src/components/mp/council-workspace.tsx")).toContain("crypto.randomUUID()");
    const a = createCouncilWorkspace("council_aaaaaaaa-1234");
    const b = createCouncilWorkspace("council_bbbbbbbb-1234");
    expect(a.id).not.toBe(b.id);
  });
});
''')

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Upload, AlertTriangle, Plus, X } from "lucide-react";
import { PageHeader, Panel, btnGhost, btnPrimary, inputCls } from "@/components/mp/kit";
import { ADAPTERS, EXPANSION_TYPES, readUpload } from "@/lib/mindprint/adapters";
import { extractEvidence } from "@/lib/mindprint/extract";
import { buildModel, snapshotOf } from "@/lib/mindprint/model";
import { duplicateOf } from "@/lib/mindprint/generators";
import { SAMPLE_PROFILE } from "@/lib/mindprint/seed";
import { audit, setState, uid, useStore } from "@/lib/mindprint/store";
import { GOALS, type Depth, type Goal, type Mindprint, type SourceDocument, type SourceType } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/scan")({
  validateSearch: (s: Record<string, unknown>): { sample?: number } => ({ sample: s.sample ? Number(s.sample) : undefined }),
  head: () => ({
    meta: [
      { title: "New Scan — MINDPRINT" },
      { name: "description", content: "Create an evidence-backed Mindprint from LinkedIn content, documents and public sources." },
      { property: "og:title", content: "New Mindprint scan" },
      { property: "og:description", content: "Paste, upload or connect sources and run the ten-stage analysis pipeline." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Scan,
});

const STAGES = ["Intake", "Normalize", "Extract Signals", "Cluster Patterns", "Detect Contradictions", "Calculate Confidence", "Build Behavioral Model", "Generate Goal-Specific Strategy", "Generate Conversation/Meeting Prep", "Save Mindprint"];
const DEPTHS: Depth[] = ["Quick Scan", "Deep Scan", "Full Intelligence"];

function Scan() {
  const { sample } = Route.useSearch();
  const navigate = useNavigate();
  const all = useStore((s) => s.mindprints);
  const integrations = useStore((s) => s.integrations);
  const aboutDefault = useStore((s) => s.settings.aboutMe);
  const connected = useMemo(() => new Set(integrations.filter((i) => i.status === "demo_connected").map((i) => i.id)), [integrations]);

  const [name, setName] = useState(""); const [role, setRole] = useState(""); const [company, setCompany] = useState("");
  const [url, setUrl] = useState(""); const [profile, setProfile] = useState(""); const [posts, setPosts] = useState("");
  const [uploads, setUploads] = useState<{ name: string; text: string }[]>([]);
  const [expansions, setExpansions] = useState<{ type: SourceType; name: string; url: string; text: string }[]>([]);
  const [goal, setGoal] = useState<Goal>("Sell"); const [depth, setDepth] = useState<Depth>("Deep Scan");
  const [about, setAbout] = useState(aboutDefault);
  const [running, setRunning] = useState(false); const [stage, setStage] = useState(-1); const [log, setLog] = useState<string[]>([]);
  const [dupDecision, setDupDecision] = useState<"merge" | "separate" | null>(null);
  const [batch, setBatch] = useState("");
  const queue = useStore((s) => s.queue);

  useEffect(() => {
    if (sample) { setName(SAMPLE_PROFILE.name); setCompany(SAMPLE_PROFILE.company); setRole(SAMPLE_PROFILE.role); setProfile(SAMPLE_PROFILE.text); }
  }, [sample]);

  const dup = duplicateOf(name, url, all);
  const hasContent = !!(profile.trim() || posts.trim() || uploads.length || expansions.some((e) => e.text.trim()));

  async function onUpload(files: FileList | null) {
    if (!files) return;
    for (const f of Array.from(files)) {
      const text = await readUpload(f);
      if (!text.trim()) { toast.error(`${f.name}: no extractable text. Try TXT/CSV/JSON or paste the content.`); continue; }
      setUploads((u) => [...u, { name: f.name, text }]);
    }
  }

  async function run() {
    if (!name.trim()) { toast.error("Add the subject's name."); return; }
    if (dup && !dupDecision) { toast.warning("Possible duplicate — choose merge or create separate."); return; }
    setRunning(true); setLog([]);
    const ctx = { connected };
    const results = [
      ADAPTERS[0].ingest({ url }, ctx),
      ADAPTERS[1].ingest({ text: profile, url }, ctx),
      ADAPTERS[2].ingest({ text: posts }, ctx),
      ...uploads.map((u) => ADAPTERS[3].ingest({ text: u.text, name: u.name }, ctx)),
      ...expansions.map((e) => ADAPTERS[6].ingest({ text: e.text, type: e.type, name: e.name || e.type, url: e.url }, ctx)),
    ];
    const docs: SourceDocument[] = results.flatMap((r) => r.documents);
    const msgs = results.map((r) => r.message).filter(Boolean);
    const limit = depth === "Quick Scan" ? 3 : depth === "Deep Scan" ? 12 : 999;
    const used = docs.slice(0, limit);
    const evidence = extractEvidence(used);
    const lines = [
      `${used.length} source document(s) accepted${docs.length > used.length ? ` (${docs.length - used.length} deferred by ${depth})` : ""}.`,
      ...msgs,
      `Text normalized into ${used.reduce((s, d) => s + d.text.split(/[.!?]/).length, 0)} segments.`,
      `${evidence.length} evidence signals extracted.`,
      "Signals clustered into communication, decision, trust and priority patterns.",
      "Contradiction scan complete.",
      "Confidence calculated from breadth, repetition, agreement, recency and contradictions.",
      "Behavioral model assembled.",
      `Strategy generated for goal: ${goal}.`,
      "Conversation and meeting prep generated.",
    ];
    for (let i = 0; i < STAGES.length; i++) {
      setStage(i); setLog((l) => [...l, lines[i] ?? ""]);
      await new Promise((r) => setTimeout(r, depth === "Quick Scan" ? 220 : 420));
    }
    let id: string;
    if (dup && dupDecision === "merge") {
      id = dup.id;
      setState((s) => ({ ...s, mindprints: s.mindprints.map((m) => {
        if (m.id !== dup.id) return m;
        const merged = { ...m, sources: [...m.sources, ...used], evidence: [...m.evidence, ...evidence], updatedAt: new Date().toISOString() };
        const snap = { id: uid("snap"), date: m.updatedAt, ...snapshotOf(m, buildModel(m)) };
        return { ...merged, snapshots: [...m.snapshots, snap] };
      }) }));
      audit("Merged new sources into Mindprint", dup.subject.name);
    } else {
      id = uid("mp");
      const mp: Mindprint = {
        id, subject: { name: name.trim(), role: role.trim() || "Role not provided", company: company.trim() || "Company not provided", headline: [role, company].filter(Boolean).join(", ") || "Headline not provided", linkedinUrl: url || undefined },
        goal, depth, sources: used, evidence, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), demo: false, favorite: false, pinned: false,
        tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced", aboutMe: about,
      };
      setState((s) => ({ ...s, mindprints: [mp, ...s.mindprints] }));
      audit("Created Mindprint", mp.subject.name);
    }
    setStage(STAGES.length);
    toast.success(evidence.length ? "Mindprint saved." : "Saved with no evidence — add content to generate a model.");
    setTimeout(() => navigate({ to: "/mindprints/$id", params: { id } }), 500);
  }

  function addBatch() {
    const lines = batch.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    setState((s) => ({ ...s, queue: [...lines.map((l) => ({ id: uid("q"), input: l, status: "awaiting_content" as const, createdAt: new Date().toISOString() })), ...s.queue] }));
    setBatch(""); toast.success(`${lines.length} target(s) queued.`);
  }

  if (running) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Analysis pipeline" title={`Building Mindprint: ${name}`} description={`${depth} · Goal: ${goal}`} />
        <Panel className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-amber/10 to-transparent animate-scanline" />
          <ol className="space-y-3">
            {STAGES.map((s, i) => (
              <li key={s} className="flex gap-4">
                <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border font-mono text-[10px]", i < stage ? "border-amber bg-amber text-primary-foreground" : i === stage ? "border-amber text-amber" : "border-line-strong text-fg-dim")}>
                  {i < stage ? <Check className="h-3.5 w-3.5" /> : i === stage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : i + 1}
                </span>
                <div><div className={cn("text-sm", i <= stage ? "text-fg" : "text-fg-dim")}>{s}</div>{log[i] && <div className="text-xs text-fg-muted">{log[i]}</div>}</div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    );
  }

  return (
    <div>
      <PageHeader eyebrow="New Scan" title="Create a Mindprint" description="Only what you provide or what an authorized connector retrieves is analyzed. Nothing is fabricated when a source is unavailable."
        actions={<Link to="/scan" search={{ sample: 1 }} className={btnGhost}>Load sample profile</Link>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Subject" eyebrow="01">
            <div className="grid gap-3 sm:grid-cols-3">
              <input className={inputCls} placeholder="Full name *" value={name} onChange={(e) => setName(e.target.value)} aria-label="Full name" />
              <input className={inputCls} placeholder="Role" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role" />
              <input className={inputCls} placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} aria-label="Company" />
            </div>
            <input className={cn(inputCls, "mt-3")} placeholder="LinkedIn profile URL" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="LinkedIn URL" />
            <p className="mt-2 text-xs text-fg-dim">{connected.has("linkedin") ? "LinkedIn connector linked (demo)." : "No authorized LinkedIn connector: the URL is stored as a reference only. Paste content below to analyze."}</p>
            {dup && (
              <div className="mt-4 rounded-sm border border-gold/40 bg-gold/10 p-3 text-sm">
                <div className="flex items-center gap-2 text-gold-2"><AlertTriangle className="h-4 w-4" />Possible duplicate: {dup.subject.name} ({dup.subject.company})</div>
                <div className="mt-2 flex gap-2">
                  {(["merge", "separate"] as const).map((d) => <button key={d} onClick={() => setDupDecision(d)} className={cn(btnGhost, "py-1 text-xs", dupDecision === d && "border-amber text-amber")}>{d === "merge" ? "Merge into existing" : "Create separate"}</button>)}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Evidence sources" eyebrow="02">
            <label className="eyebrow mb-1.5 block">Profile text / About section</label>
            <textarea className={cn(inputCls, "min-h-28")} value={profile} onChange={(e) => setProfile(e.target.value)} placeholder="Paste headline, About section and experience…" />
            <label className="eyebrow mb-1.5 mt-4 block">Posts & comments (separate with a blank line)</label>
            <textarea className={cn(inputCls, "min-h-28")} value={posts} onChange={(e) => setPosts(e.target.value)} placeholder="Paste recent posts or comments…" />
            <div className="mt-4">
              <label className={cn(btnGhost, "cursor-pointer")}><Upload className="h-4 w-4" />Upload PDF / TXT / CSV / JSON<input type="file" multiple accept=".pdf,.txt,.csv,.json" className="hidden" onChange={(e) => onUpload(e.target.files)} /></label>
              <div className="mt-2 flex flex-wrap gap-2">{uploads.map((u, i) => <span key={i} className="flex items-center gap-1 rounded-sm border border-line px-2 py-1 text-xs">{u.name}<button aria-label="Remove" onClick={() => setUploads((x) => x.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button></span>)}</div>
            </div>
          </Panel>

          <Panel title="Public-source expansion" eyebrow="03 · Optional" action={
            <select className="rounded-sm border border-line-strong bg-panel-2 px-2 py-1 text-xs" value="" onChange={(e) => { const t = EXPANSION_TYPES.find((x) => x.type === e.target.value); if (t) setExpansions((x) => [...x, { type: t.type, name: t.label, url: "", text: "" }]); }} aria-label="Add source">
              <option value="">+ Add source</option>{EXPANSION_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
            </select>}>
            {!expansions.length && <p className="text-sm text-fg-muted">Add a company bio, article, podcast or video transcript, X posts or meeting notes. {connected.has("firecrawl") ? "Firecrawl is linked (demo)." : "Public-web retrieval isn't connected, so paste the text."}</p>}
            <div className="space-y-4">
              {expansions.map((ex, i) => (
                <div key={i} className="rounded-sm border border-line p-3">
                  <div className="mb-2 flex items-center justify-between"><span className="eyebrow text-amber">{ex.name}</span><button aria-label="Remove source" onClick={() => setExpansions((x) => x.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button></div>
                  <input className={inputCls} placeholder="Source URL (optional)" value={ex.url} onChange={(e) => setExpansions((x) => x.map((y, j) => j === i ? { ...y, url: e.target.value } : y))} />
                  <textarea className={cn(inputCls, "mt-2 min-h-20")} placeholder="Paste the text" value={ex.text} onChange={(e) => setExpansions((x) => x.map((y, j) => j === i ? { ...y, text: e.target.value } : y))} />
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Goal & depth" eyebrow="04">
            <div className="grid grid-cols-2 gap-1.5">{GOALS.map((g) => <button key={g} onClick={() => setGoal(g)} className={cn("rounded-sm border px-2 py-2 text-xs", goal === g ? "border-amber bg-amber/10 text-amber" : "border-line-strong text-fg-muted hover:border-amber/40")}>{g}</button>)}</div>
            <div className="mt-4 grid grid-cols-3 gap-1.5">{DEPTHS.map((d) => <button key={d} onClick={() => setDepth(d)} className={cn("rounded-sm border px-2 py-2 text-[11px]", depth === d ? "border-amber bg-amber/10 text-amber" : "border-line-strong text-fg-muted")}>{d}</button>)}</div>
            <label className="eyebrow mb-1.5 mt-4 block">About me / my company (two-sided fit)</label>
            <textarea className={cn(inputCls, "min-h-24")} value={about} onChange={(e) => setAbout(e.target.value)} />
            <button className={cn(btnPrimary, "mt-4 w-full")} onClick={run}>{hasContent ? "Run analysis" : "Save without evidence"}</button>
            {!hasContent && <p className="mt-2 text-xs text-fg-dim">No content yet. A Mindprint can be saved, but no model will be generated until evidence is added.</p>}
          </Panel>

          <Panel title="Batch scan queue" eyebrow="Upgrade">
            <textarea className={cn(inputCls, "min-h-20")} value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="One name or LinkedIn URL per line" />
            <button className={cn(btnGhost, "mt-2 w-full")} onClick={addBatch}><Plus className="h-4 w-4" />Add to queue</button>
            <div className="mt-3 space-y-1.5">
              {queue.slice(0, 6).map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-2 rounded-sm border border-line px-2 py-1.5 text-xs">
                  <span className="truncate">{q.input}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase text-gold-2">Awaiting content</span>
                    <button className="text-amber hover:underline" onClick={() => { if (q.input.startsWith("http")) setUrl(q.input); else setName(q.input); setState((s) => ({ ...s, queue: s.queue.filter((x) => x.id !== q.id) })); }}>Load</button>
                  </span>
                </div>
              ))}
              {!queue.length && <p className="text-xs text-fg-dim">Queued targets wait for content — nothing is scraped without an authorized source.</p>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

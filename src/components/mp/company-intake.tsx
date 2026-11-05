import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Linkedin, ListPlus, Upload, Trash2, FileText, ScanLine, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { inputCls } from "./kit";
import { uid } from "@/lib/mindprint/store";
import { addScansToCompany, goldenOverlaps, parseLinkedInList, queueLinkedInMembers } from "@/lib/mindprint/company-intake";
import { nextGoldenVersion, normalizeGoldenJson, normalizeGoldenText, normalizeLiveGoldenReport } from "@/lib/mindprint/golden-report";
import type { CompanyIntelligence } from "@/lib/mindprint/company";
import type { CompanyGoldenReport, CompanyWorkspace, Mindprint } from "@/lib/mindprint/types";

const field = `${inputCls} w-full min-w-0`;
const now = () => new Date().toISOString();
type Persist = (w: CompanyWorkspace, action: string) => void;
const money = (n?: number) => (n === undefined ? "not stated" : `$${n.toLocaleString()}`);

/** Select many saved scans at once. Searches every saved scan — no result cap. */
export function BulkScanPicker({ w, mps, onSave }: { w: CompanyWorkspace; mps: Mindprint[]; onSave: Persist }) {
  const [query, setQuery] = useState(""), [picked, setPicked] = useState<Set<string>>(new Set()), [open, setOpen] = useState(false);
  const linked = useMemo(() => new Set(w.members.flatMap(m => m.mindprintId ? [m.mindprintId] : [])), [w.members]);
  const list = mps.filter(mp => !mp.demo && `${mp.subject.name} ${mp.subject.company} ${mp.subject.role}`.toLowerCase().includes(query.toLowerCase()));
  const toggle = (id: string) => setPicked(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}><ListPlus />Add saved scans</Button>;
  return <section className="space-y-3 border border-line bg-panel-2 p-4" aria-label="Add saved scans">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg">Add saved scans</h3><span className="text-xs text-fg-dim">{picked.size} selected · {list.length} of {mps.filter(m => !m.demo).length} shown</span></div>
    <input aria-label="Search all saved scans" placeholder="Search all saved scans…" className={field} value={query} onChange={e => setQuery(e.target.value)} />
    <div className="max-h-72 divide-y divide-line overflow-y-auto border border-line">
      {!list.length && <p className="p-3 text-sm text-fg-muted">No saved scans match.</p>}
      {list.map(mp => { const already = linked.has(mp.id); return <label key={mp.id} className={`flex min-w-0 items-center gap-3 p-3 text-sm ${already ? "opacity-50" : "cursor-pointer"}`}>
        <input type="checkbox" disabled={already} checked={picked.has(mp.id)} onChange={() => toggle(mp.id)} aria-label={`Select ${mp.subject.name}`} />
        <span className="w-0 min-w-0 flex-1 truncate">{mp.subject.name} · {mp.subject.role} · {mp.subject.company}</span>
        {already && <span className="shrink-0 text-xs">Already linked</span>}
      </label>; })}
    </div>
    <p className="text-xs text-fg-dim">Added scans start as pending. Nothing is included in company analytics until you authorize each report in the roster.{!w.leaderMemberId && " The first selected scan becomes leader because none is set."}</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={!picked.size} onClick={() => { const r = addScansToCompany(w, mps.filter(m => picked.has(m.id)), now(), () => uid("cm")); onSave(r.workspace, `Added ${r.added} saved scans (pending authorization)`); toast.success(`${r.added} added${r.skipped ? `, ${r.skipped} skipped (already linked)` : ""}.`); setPicked(new Set()); setOpen(false); }}>Add {picked.size || ""} to company</Button>
      <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
    </div>
  </section>;
}

/** Paste many LinkedIn profile URLs; each becomes a pending member awaiting a scan. */
export function LinkedInIntake({ w, onSave, returnTo }: { w: CompanyWorkspace; onSave: Persist; returnTo: "companies" | "company-mindprint" }) {
  const [text, setText] = useState("");
  const parsed = parseLinkedInList(text, w.members.flatMap(m => m.linkedinUrl ? [m.linkedinUrl] : []));
  const queued = w.members.filter(m => m.linkedinUrl && !m.mindprintId);
  return <section className="space-y-3 border border-line p-4" aria-label="LinkedIn intake">
    <h3 className="flex items-center gap-2 text-lg"><Linkedin className="h-4 w-4 text-amber" />Queue LinkedIn profiles</h3>
    <textarea aria-label="LinkedIn profile URLs" placeholder={"https://www.linkedin.com/in/…\nOne per line"} className={`${field} min-h-24 font-mono text-xs`} value={text} onChange={e => setText(e.target.value)} />
    {!!text.trim() && <p className="text-xs text-fg-dim">{parsed.valid.length} valid · {parsed.duplicate.length} duplicate · {parsed.invalid.length} invalid{parsed.invalid.length ? ` (${parsed.invalid.slice(0, 3).join(", ")})` : ""}</p>}
    <Button disabled={!parsed.valid.length} onClick={() => { onSave(queueLinkedInMembers(w, parsed.valid, now(), () => uid("cm")), `Queued ${parsed.valid.length} LinkedIn profiles for scanning`); toast.success(`${parsed.valid.length} queued. Scan each to link it.`); setText(""); }}>Queue {parsed.valid.length || ""} profiles</Button>
    {!!queued.length && <ul className="divide-y divide-line">{queued.map(m => <li key={m.id} className="flex min-w-0 items-center gap-3 py-2 text-xs">
      <span className="w-0 min-w-0 flex-1 truncate font-mono">{m.linkedinUrl}</span>
      <Button asChild size="sm"><Link to="/scan" search={{ companyWorkspace: w.id, companyMember: m.id, companyReturn: returnTo }}>Scan</Link></Button>
    </li>)}</ul>}
  </section>;
}

async function pdfText(file: File) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    pages.push(c.items.map(it => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join(""));
  }
  return pages.join("\n");
}


export function LiveGoldenReportScanner({ w, onSave }: { w: CompanyWorkspace; onSave: Persist }) {
  const [url, setUrl] = useState(w.website ?? "");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function api(body: Record<string, unknown>) {
    const r = await fetch("/api/golden-report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({})) as Record<string, unknown>;
    if (!r.ok) throw new Error(typeof data.error === "string" ? data.error : "Golden Report request failed.");
    return data;
  }

  async function run() {
    if (!url.trim()) { setError("Enter the company website."); return; }
    setBusy(true); setError(""); setStatus("Starting full company scan…");
    try {
      const started = await api({ action: "start", url: url.trim(), company: w.name });
      const scanId = typeof started.scan_id === "string" ? started.scan_id : "";
      if (!scanId) throw new Error("The scanner did not return a scan id.");
      setStatus(started.reused ? "Existing Golden Report found. Loading…" : "Scanning website, operations, friction, CRM patterns, and financial leakage…");

      let row: Record<string, unknown> | null = null;
      for (let attempt = 0; attempt < 120; attempt++) {
        if (attempt) await new Promise(resolve => setTimeout(resolve, 3000));
        row = await api({ action: "status", scanId });
        const scanStatus = typeof row.status === "string" ? row.status : "running";
        const stages = row.stage_status && typeof row.stage_status === "object"
          ? row.stage_status as Record<string, { state?: string }> : {};
        const active = Object.entries(stages).filter(([,v]) => v?.state === "running").map(([k]) => k.replaceAll("_", " "));
        setStatus(scanStatus === "completed" ? "Golden Report complete." : active.length ? `Running: ${active.join(", ")}…` : "Building 14-chapter Golden Report…");
        if (scanStatus === "failed") throw new Error(typeof row.error_message === "string" ? row.error_message : "Golden Report scan failed.");
        if (scanStatus === "completed") break;
      }
      if (!row || row.status !== "completed") throw new Error("Golden Report scan did not complete in the polling window.");
      const draft = normalizeLiveGoldenReport(row.report, w.name);
      const host = (() => { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ""); } catch { return w.name.toLowerCase().replace(/\s+/g, "-"); } })();
      const fileName = `${host}-golden-report-live.json`;
      const report: CompanyGoldenReport = {
        ...draft,
        id: uid("gr"),
        fileName,
        format: "json",
        version: nextGoldenVersion(w.goldenReports, fileName),
        uploadedAt: now(),
      };
      onSave({ ...w, website: url.trim(), goldenReports: [...(w.goldenReports ?? []), report], updatedAt: now() }, `Ran live Golden Report scan ${scanId}`);
      toast.success(`Golden Report complete: ${report.findings.length} findings and ${report.leaks.length} quantified leaks added to Company Mindprint.`);
      setStatus("Saved to this Company Mindprint.");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Golden Report scan failed.";
      setError(message); setStatus("");
    } finally { setBusy(false); }
  }

  return <section className="space-y-3 border border-amber/30 bg-amber/5 p-4" aria-label="Live Golden Report scanner">
    <div>
      <h3 className="flex items-center gap-2 text-lg text-amber"><ScanLine className="h-4 w-4"/>Run Golden Report</h3>
      <p className="mt-1 text-xs text-fg-muted">Scan the company directly from its website using the full Aetheris 14-chapter forensic engine. The completed report is saved into this Company Mindprint and cross-mapped against authorized team evidence.</p>
    </div>
    <div className="flex flex-col gap-2 sm:flex-row">
      <input aria-label="Company website for Golden Report" className={field} placeholder="https://company.com" value={url} onChange={e=>setUrl(e.target.value)} disabled={busy}/>
      <Button type="button" onClick={()=>void run()} disabled={busy || !url.trim()}>{busy ? <Loader2 className="animate-spin"/> : <ScanLine/>}{busy ? "Scanning…" : "Run Golden Report"}</Button>
    </div>
    {status && <p className="text-xs text-amber">{status}</p>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
  </section>;
}

export function GoldenReports({ w, onSave }: { w: CompanyWorkspace; onSave: Persist }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const reports = (w.goldenReports ?? []).filter(r => !r.deletedAt);
  async function upload(file: File) {
    setBusy(true); setError("");
    try {
      if (file.size > 15e6) throw new Error("File is larger than 15 MB.");
      const ext = file.name.toLowerCase().split(".").pop();
      const format = ext === "json" ? "json" : ext === "pdf" ? "pdf" : ext === "md" || ext === "markdown" ? "md" : ext === "txt" ? "txt" : null;
      if (!format) throw new Error("Use JSON, TXT, MD or a text-selectable PDF.");
      const draft = format === "json" ? normalizeGoldenJson(JSON.parse(await file.text())) : normalizeGoldenText(format === "pdf" ? await pdfText(file) : await file.text());
      const report: CompanyGoldenReport = { ...draft, id: uid("gr"), fileName: file.name.slice(0, 120), format, version: nextGoldenVersion(w.goldenReports, file.name.slice(0, 120)), uploadedAt: now() };
      onSave({ ...w, goldenReports: [...(w.goldenReports ?? []), report], updatedAt: now() }, `Imported Golden Report ${report.fileName} v${report.version}`);
      toast.success(`${report.findings.length} findings, ${report.leaks.length} leaks imported.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not read this file."); } finally { setBusy(false); }
  }
  return <section className="space-y-4 border-t border-line pt-6" aria-label="Golden Reports">
    <h2 className="flex items-center gap-2 text-xl"><FileText className="text-amber" />Golden Reports</h2>
    <LiveGoldenReportScanner w={w} onSave={onSave}/>
    <p className="text-sm text-fg-muted">Import an Aetheris Golden Report (JSON preferred, TXT, MD, or text-selectable PDF). Only extracted findings, leaks and summary are saved to this private workspace — never the original file. Scanned image PDFs cannot be read.</p>
    <label className="inline-flex cursor-pointer items-center gap-2 border border-line px-4 py-2 text-sm hover:border-amber"><Upload className="h-4 w-4" />{busy ? "Reading…" : "Upload report"}<input type="file" className="sr-only" aria-label="Upload Golden Report" accept=".json,.txt,.md,.markdown,.pdf,application/json,text/plain,application/pdf" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} /></label>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {!reports.length && <p className="text-sm text-fg-dim">No Golden Reports imported.</p>}
    {reports.map(r => <article key={r.id} className="space-y-2 border border-line bg-panel-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words text-amber">{r.title} · v{r.version}</h3><p className="text-xs text-fg-dim">{r.fileName} · {r.format.toUpperCase()} · {new Date(r.uploadedAt).toLocaleDateString()}{r.companyName ? ` · ${r.companyName}` : ""}</p></div>
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${r.title}`} onClick={() => { if (window.confirm("Remove this imported report?")) onSave({ ...w, goldenReports: (w.goldenReports ?? []).map(x => x.id === r.id ? { ...x, deletedAt: now() } : x), updatedAt: now() }, "Removed Golden Report"); }}><Trash2 /></Button></div>
      {r.executiveSummary && <p className="text-sm text-fg-muted">{r.executiveSummary}</p>}
      <p className="text-xs">Exposure (as stated in report): {r.exposureLow === undefined && r.exposureHigh === undefined ? "not stated" : `${money(r.exposureLow)} – ${money(r.exposureHigh)}`}</p>
      {!!r.findings.length && <details className="text-sm"><summary className="cursor-pointer text-amber">{r.findings.length} findings</summary><ul className="mt-2 space-y-2">{r.findings.map((f, i) => <li key={i}><span>{f.verified ? "VERIFIED" : "UNVERIFIED"} · {f.title}</span>{f.confidence !== undefined && <span className="text-fg-dim"> · report confidence {Math.round(f.confidence * 100)}%</span>}<p className="text-xs text-fg-muted">{f.summary}</p>{!!f.evidence.length && <p className="text-xs text-fg-dim">Evidence: {f.evidence.join("; ")}</p>}{!!f.recommendations.length && <p className="text-xs text-fg-dim">Recommendations: {f.recommendations.join("; ")}</p>}</li>)}</ul></details>}
      {!!r.leaks.length && <details className="text-sm"><summary className="cursor-pointer text-amber">{r.leaks.length} leaks</summary><ul className="mt-2 space-y-1">{r.leaks.map((l, i) => <li key={i} className="text-xs">{l.name} · {money(l.annualLow)} – {money(l.annualHigh)} / yr{l.rootCause ? ` · ${l.rootCause}` : ""}</li>)}</ul></details>}
    </article>)}
  </section>;
}

export function GoldenOverlapPanel({ w, d }: { w: CompanyWorkspace; d: CompanyIntelligence }) {
  const reports = (w.goldenReports ?? []).filter(r => !r.deletedAt);
  if (!reports.length) return null;
  const overlaps = goldenOverlaps(w, d);
  return <section className="space-y-3" aria-label="Golden Report cross-links">
    <h3 className="text-lg">Golden Report × team evidence</h3>
    <p className="text-xs text-fg-muted">HYPOTHESIS ONLY — shared vocabulary between report items and authorized staff evidence. Overlap is not causation and does not assign responsibility.</p>
    {!overlaps.length && <p className="text-sm text-fg-dim">No overlap between imported report items and authorized team evidence.</p>}
    {overlaps.map(o => <article key={o.id} className="border-l-2 border-amber pl-4 text-sm">
      <p><span className="text-amber">{o.kind === "leak" ? "Leak" : o.verified ? "Verified finding" : "Unverified finding"}</span> · {o.item}</p>
      <p className="text-xs text-fg-dim">Source: {o.reportTitle}{o.terms.length ? ` · shared terms: ${o.terms.join(", ")}` : ""}{o.signals.length ? ` · related signals: ${o.signals.join(", ")}` : ""}</p>
      <p className="text-xs">Authorized profiles: {o.members.map((m, i) => <span key={m.id}>{i ? ", " : ""}<Link to="/mindprints/$id" params={{ id: m.mindprintId }} className="underline">{m.name}</Link></span>)}</p>
    </article>)}
  </section>;
}

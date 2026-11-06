import { useState } from "react";
import { toast } from "sonner";
import { normalizeGoldenJson, normalizeGoldenText, nextGoldenVersion } from "@/lib/mindprint/golden-report";
import { readGoldenReportPdf } from "@/lib/mindprint/golden-pdf-reader";
import { runLeakReasoning } from "@/lib/mindprint/leak-reasoning";
import { setState, uid, useStore } from "@/lib/mindprint/store";
import type { Mindprint, CompanyGoldenReport, CompanyWorkspace } from "@/lib/mindprint/types";

const FILE_TYPES = /\.(pdf|json|txt|md)$/i;
export function isGoldenReportFile(file: File): boolean {
  return FILE_TYPES.test(file.name);
}

/** The same import function is used by the file picker and dashboard-wide drop zone. */
export function usePersonGoldenReportUpload(mp: Mindprint | undefined) {
  const [busy, setBusy] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<string>("");
  async function upload(file?: File) {
    if (!file || !mp) return;
    if (!isGoldenReportFile(file)) { toast.error("Drop a Golden Report PDF, JSON, TXT or Markdown file."); return; }
    if (file.size > 50 * 1024 * 1024) { toast.error("Golden Reports must be 50 MB or smaller."); return; }
    if (busy) { toast.info("A Golden Report is already being imported."); return; }
    setBusy(true);
    setPdfProgress("");
    try {
      const extension = file.name.split(".").pop()?.toLowerCase() as CompanyGoldenReport["format"];
      const draft = extension === "pdf" ? await readGoldenReportPdf(file, (read, total) => setPdfProgress("Reading PDF page " + read + " of " + total))
        : extension === "json" ? normalizeGoldenJson(JSON.parse(await file.text()))
        : normalizeGoldenText(await file.text());
      const company = (draft.companyName || mp.subject.company || "").trim();
      if (!company || company.toLowerCase() === "company not provided") {
        throw new Error("Set this person's company in the profile before attaching the Golden Report.");
      }
      const now = new Date().toISOString();
      setState(state => {
        // Do not apply the file to another person if the user changed profiles while parsing.
        if (!state.mindprints.some(person => person.id === mp.id)) return state;
        const previous = state.companyWorkspaces.find(w => !w.deletedAt && w.name.trim().toLowerCase() === company.toLowerCase());
        const report: CompanyGoldenReport = {
          ...draft,
          id: uid("gr"),
          fileName: file.name,
          format: extension,
          version: nextGoldenVersion(previous?.goldenReports, file.name),
          uploadedAt: now,
          matchedMindprintIds: [mp.id],
          companyName: company,
        };
        const next: CompanyWorkspace = previous
          ? { ...previous, goldenReports: [...(previous.goldenReports || []), report], updatedAt: now }
          : { id: uid("cw"), name: company, members: [], actions: [], relationships: [], goldenReports: [report], createdAt: now, updatedAt: now };
        return {
          ...state,
          companyWorkspaces: previous ? state.companyWorkspaces.map(w => w.id === previous.id ? next : w) : [...state.companyWorkspaces, next],
          mindprints: state.mindprints.map(person => person.id === mp.id
            ? { ...person, goldenReportIds: [...new Set([...(person.goldenReportIds || []), report.id])], updatedAt: now }
            : person),
        };
      });
      toast.success("Golden Report attached to " + mp.subject.name + ". Connections updated.", {
        description: extension === "pdf" ? "PDF text extracted locally. Page excerpts are unverified research leads, not conclusions about this person." : undefined,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not import Golden Report.");
    } finally {
      setBusy(false);
      setPdfProgress("");
    }
  }
  return { upload, busy, pdfProgress };
}

export function PersonGoldenReportConnections({ mp, upload, busy, pdfProgress }: {
  mp: Mindprint;
  upload: (file?: File) => Promise<void>;
  busy: boolean;
  pdfProgress?: string;
}) {
  const workspaces = useStore(state => state.companyWorkspaces);
  const linked = workspaces.flatMap(w => (w.goldenReports || [])
    .filter(report => !report.deletedAt && report.matchedMindprintIds?.includes(mp.id))
    .map(report => ({ w, r: report })));
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const [runCount, setRunCount] = useState(0);
  const reasoning = reasoningOpen && runCount > 0
    ? runLeakReasoning(mp, linked.map(({ r }) => r))
    : [];
  const matched = reasoning.filter(item => item.assessment === "documented_overlap").length;

  return <section className="mt-6 space-y-3 border border-line p-4" aria-label="Golden Report connections">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg">Golden Reports linked to {mp.subject.name}</h2>
        <p className="text-sm text-fg-muted">{linked.length} attached reports · Profile analyst context updates automatically after upload</p>
      </div>
      <button type="button" disabled={linked.length === 0 || busy}
        onClick={() => { setReasoningOpen(true); setRunCount(n => n + 1); }}
        className="min-h-10 border border-amber px-3 py-2 text-sm font-semibold text-amber disabled:opacity-50">
        Run Leak Reasoning
      </button>
    </div>
    <label className="inline-flex cursor-pointer items-center border border-line px-3 py-2 text-sm focus-within:border-amber">
      {busy ? (pdfProgress || "Reading report…") : "Upload Golden Report (PDF up to 500 pages, JSON, TXT, MD)"}
      <input type="file" accept=".pdf,.json,.txt,.md,application/pdf" disabled={busy} className="sr-only"
        onChange={event => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
    </label>
    <p className="text-xs text-fg-muted">Drop a file anywhere on the person's dashboard. PDF limit: 500 pages, 50 MB. Original files are not stored.</p>
    <details className="border border-line bg-panel-2 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Attached Golden Reports ({linked.length}) · Expand details</summary>
      <div className="mt-3 space-y-2">
        {linked.length === 0 && <p className="text-sm text-fg-muted">No Golden Reports attached yet.</p>}
        {linked.map(({r,w}) => <article key={r.id} className="border-l-2 border-line pl-3 text-sm">
          <p><strong>{r.fileName}</strong> · {w.name}</p>
          <p className="text-xs text-fg-muted">{r.findings.length} findings · {r.leaks.length} reported leaks · Attached {r.uploadedAt.slice(0,10)}</p>
          <details className="mt-2"><summary className="cursor-pointer text-xs text-amber">View findings</summary>
            <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">{r.findings.map((f,i) => <p key={i} className="text-xs"><strong>{f.title}</strong>: {f.summary}</p>)}</div>
          </details>
        </article>)}
      </div>
    </details>
    {reasoningOpen && <section className="space-y-3 border-t border-line pt-4" aria-live="polite" aria-label="Leak reasoning results">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-semibold">Leak Reasoning · Evidence & blind spots</h3>
        <button type="button" className="border border-line px-3 py-2 text-xs" onClick={() => setReasoningOpen(false)}>Minimize analysis</button>
      </div>
      <p className="text-xs text-fg-muted">{reasoning.length} report issues examined · {matched} document-to-profile text overlaps. Evidence matching uses saved sources only, no additional AI credits or unsupported causal predictions.</p>
      {reasoning.length === 0 && <p className="text-sm text-fg-muted">No findings available. The uploaded report may have an executive summary but no structured findings.</p>}
      {reasoning.map(item => <details key={item.id} className="border border-line bg-panel-2 p-3" open={item.assessment === "documented_overlap"}>
        <summary className="cursor-pointer font-semibold">{item.issue} <span className="ml-2 text-xs font-normal text-fg-muted">{item.assessment === "documented_overlap" ? "Source overlap" : "Needs evidence"}</span></summary>
        <div className="mt-3 space-y-3 text-sm">
          <p className="text-xs text-fg-muted">Golden Report: {item.reportName} · {item.company}</p>
          <p><strong>Finding from report:</strong> {item.documentedFinding || "No explanation provided by the report."}</p>
          {item.financialExposure && <p><strong>Reported exposure:</strong> {item.financialExposure}</p>}
          <p><strong>What the connection means:</strong> {item.rationale}</p>
          <div><strong>Company source excerpts</strong>{item.reportEvidence.length
            ? item.reportEvidence.map((excerpt,i)=><blockquote key={i} className="mt-2 border-l-2 border-amber/60 pl-3 text-xs">{excerpt}</blockquote>)
            : <p className="text-xs text-fg-muted">No separate source excerpts included in the uploaded report finding.</p>}</div>
          <div><strong>Mindprint evidence connections</strong>{item.evidence.length
            ? item.evidence.map(e=><article key={e.id} className="mt-2 border-l-2 border-line pl-3 text-xs">
              <p>Source: {e.url?.startsWith("https://") ? <a href={e.url} target="_blank" rel="noopener noreferrer" className="text-amber underline">{e.source}</a> : e.source} · Matched terms: {e.sharedTerms.join(", ")}</p>
              <blockquote className="mt-1">{e.excerpt}</blockquote>
            </article>)
            : <p className="text-xs text-fg-muted">No attributable match identified.</p>}</div>
          <div><strong>Blind spots the owner should verify</strong>
            <ul className="mt-2 list-disc space-y-1 pl-5">{item.blindSpots.map((spot,i)=><li key={i}>{spot}</li>)}</ul>
          </div>
          <div><strong>Records that could confirm or disprove the cause</strong>
            <ul className="mt-2 list-disc space-y-1 pl-5">{item.followUp.map((question,i)=><li key={i}>{question}</li>)}</ul>
          </div>
        </div>
      </details>)}
    </section>}
  </section>;
}

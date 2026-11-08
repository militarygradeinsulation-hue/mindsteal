import { useState } from "react";
import { toast } from "sonner";
import { normalizeGoldenJson, normalizeGoldenText, nextGoldenVersion } from "@/lib/mindprint/golden-report";
import { readGoldenReportPdf } from "@/lib/mindprint/golden-pdf-reader";
import { runLeakReasoning } from "@/lib/mindprint/leak-reasoning";
import { LeakReasoningDashboard } from "@/components/mp/leak-reasoning-dashboard";
import { getState, refreshStoreFromCloud, setState, uid, useStore } from "@/lib/mindprint/store";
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
  const [reasoningBusy, setReasoningBusy] = useState(false);
  const [reasoning, setReasoning] = useState<ReturnType<typeof runLeakReasoning>>([]);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [syncedFromCloud, setSyncedFromCloud] = useState(false);
  const [runCount, setRunCount] = useState(0);
  async function refreshLeakReasoning() {
    if (reasoningBusy || busy) return;
    setReasoningBusy(true);
    try {
      const cloudSynced = await refreshStoreFromCloud();
      const latest = getState();
      const profile = latest.mindprints.find(person => person.id === mp.id) ?? mp;
      const reports = latest.companyWorkspaces
        .filter(w => !w.deletedAt)
        .flatMap(w => w.goldenReports || [])
        .filter(report => !report.deletedAt && report.matchedMindprintIds?.includes(mp.id));
      const findings = runLeakReasoning(profile, reports);
      const legacyPdf = reports.filter(report => report.format === "pdf" &&
        report.findings.length > 0 &&
        report.findings.every(finding => /^Pages? \\d+(?:[–-]\\d+)? source excerpts?$/i.test(finding.title)));
      if (legacyPdf.length) {
        toast.warning("Older Golden PDF imports were saved as clipped page excerpts. Re-upload the original PDF to unlock chapter-by-chapter analysis.", {
          description: legacyPdf.map(report => report.fileName).slice(0, 2).join(", "),
        });
      }
      setReasoning(findings);
      setSyncedFromCloud(cloudSynced);
      setLastSynced(new Date().toLocaleString());
      setRunCount(n => n + 1);
      setReasoningOpen(true);
      if (!cloudSynced) toast.info("Cloud sync unavailable. Reasoning rebuilt from your latest local saved reports and Mindprint.");
      else toast.success("Leak Reasoning refreshed with the latest synced profile and reports.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to refresh Leak Reasoning.");
    } finally {
      setReasoningBusy(false);
    }
  }

  return <section className="mt-6 space-y-3 border border-line p-4" aria-label="Golden Report connections">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg">Golden Reports linked to {mp.subject.name}</h2>
        <p className="text-sm text-fg-muted">{linked.length} attached reports · Profile analyst context updates automatically after upload</p>
      </div>
      <button type="button" disabled={linked.length === 0 || busy || reasoningBusy}
        onClick={() => void refreshLeakReasoning()}
        className="min-h-10 border border-amber px-3 py-2 text-sm font-semibold text-amber disabled:opacity-50">
        {reasoningBusy ? "Syncing sources…" : reasoningOpen ? "Sync & Run Again" : "Run Leak Reasoning"}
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
    {reasoningOpen && <><p role="status" className="text-xs text-fg-muted">Run {runCount} · {syncedFromCloud ? "Cloud vault synchronized" : "Local data refreshed"} · {lastSynced ?? "Not run"} · {reasoning.length} issues analyzed</p><LeakReasoningDashboard key={mp.id + ":" + runCount} items={reasoning} onClose={() => setReasoningOpen(false)} /></> }
  </section>;
}

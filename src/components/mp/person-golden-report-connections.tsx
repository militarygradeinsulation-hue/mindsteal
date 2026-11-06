import { useState } from "react";
import { toast } from "sonner";
import { normalizeGoldenJson, normalizeGoldenText, nextGoldenVersion } from "@/lib/mindprint/golden-report";
import { sharedReportTerms } from "@/lib/mindprint/person-golden-connections";
import { setState, uid, useStore } from "@/lib/mindprint/store";
import type { Mindprint, CompanyGoldenReport, CompanyWorkspace } from "@/lib/mindprint/types";

export function PersonGoldenReportConnections({ mp }: { mp: Mindprint }) {
  const workspaces = useStore(s => s.companyWorkspaces);
  const [busy, setBusy] = useState(false);
  const linked = workspaces.flatMap(w => (w.goldenReports ?? []).filter(r => !r.deletedAt && r.matchedMindprintIds?.includes(mp.id)).map(r => ({ w, r })));
  const connections = linked.flatMap(({ r }) => r.findings.flatMap(f => {
    const hits = mp.evidence.map((e, i) => ({ i, terms: sharedReportTerms(f.title + " " + f.summary, JSON.stringify(e)) })).filter(e => e.terms.length >= 2);
    return hits.length ? [{ r, f, hits: hits.slice(0, 3) }] : [];
  })).slice(0, 40);
  async function upload(file?: File) {
    if (!file) return;
    if (!/\.(json|txt|md)$/i.test(file.name) || file.size > 10000000) { toast.error("Upload JSON, TXT or MD under 10 MB."); return; }
    setBusy(true);
    try {
      const raw = await file.text();
      const draft = file.name.toLowerCase().endsWith(".json") ? normalizeGoldenJson(JSON.parse(raw)) : normalizeGoldenText(raw);
      const company = (draft.companyName || mp.subject.company || "").trim();
      if (!company || company === "Company not provided") throw Error("Set the person's company before uploading.");
      const now = new Date().toISOString();
      setState(s => {
        const old = s.companyWorkspaces.find(w => !w.deletedAt && w.name.toLowerCase() === company.toLowerCase());
        const report: CompanyGoldenReport = { ...draft, id: uid("gr"), fileName: file.name, format: file.name.endsWith(".json") ? "json" : file.name.endsWith(".md") ? "md" : "txt", version: nextGoldenVersion(old?.goldenReports, file.name), uploadedAt: now, matchedMindprintIds: [mp.id] };
        const next: CompanyWorkspace = old ? { ...old, goldenReports: [...(old.goldenReports ?? []), report], updatedAt: now } : { id: uid("cw"), name: company, members: [], actions: [], relationships: [], goldenReports: [report], createdAt: now, updatedAt: now };
        return { ...s, companyWorkspaces: old ? s.companyWorkspaces.map(w => w.id === old.id ? next : w) : [...s.companyWorkspaces, next], mindprints: s.mindprints.map(m => m.id === mp.id ? { ...m, goldenReportIds: [...new Set([...(m.goldenReportIds ?? []), report.id])], updatedAt: now } : m) };
      });
      toast.success("Golden Report attached. Connections updated.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not parse report."); }
    finally { setBusy(false); }
  }
  return <section className="mt-6 space-y-3 border border-line p-4">
    <h2 className="text-lg">Golden Report connections</h2>
    <p className="text-sm text-fg-muted">Compare a company report with this person's evidence. Shared language suggests possible connections, not responsibility or causation.</p>
    <label className="inline-block cursor-pointer border border-line px-3 py-2 text-sm">{busy ? "Reading..." : "Upload Golden Report (JSON, TXT, MD)"}<input type="file" accept=".json,.txt,.md" disabled={busy} className="sr-only" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
    <p className="text-xs text-fg-muted">{linked.length} reports attached. {connections.length} candidate connections.</p>
    {connections.map(({ r, f, hits }, i) => <article key={r.id + i} className="border-l-2 border-amber pl-3"><h3 className="text-sm font-medium">{f.title}</h3><p className="text-xs text-fg-muted">{r.fileName}</p>{hits.map(h => <p key={h.i} className="text-xs">Evidence #{h.i + 1}: {h.terms.join(", ")}</p>)}</article>)}
  </section>;
}

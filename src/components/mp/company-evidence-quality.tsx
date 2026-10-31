import { useMemo } from "react";
import type { CompanyWorkspace, Mindprint } from "@/lib/mindprint/types";
import { deriveCompany } from "@/lib/mindprint/company";
import { citeMindprint } from "@/lib/mindprint/research/observation-citations";
import { evidenceCoverage } from "@/lib/mindprint/research/evidence-coverage";
import { importGoldenEvidence } from "@/lib/mindprint/intelligence/golden-evidence-import";
import { importWorkflowEvidence } from "@/lib/mindprint/intelligence/workflow-evidence";
import { buildCompanyEvidenceGraph } from "@/lib/mindprint/intelligence/company-evidence-graph";

/** Evidence quality review; no inferred employee ranking or hidden private context. */
export function CompanyEvidenceQuality({ workspace, mindprints }: { workspace: CompanyWorkspace; mindprints: Mindprint[] }) {
  const summary = useMemo(() => {
    const intelligence = deriveCompany(workspace, mindprints);
    const goldenGraph = importGoldenEvidence(workspace);
    const workflowGraph = importWorkflowEvidence(workspace);
    const combined = buildCompanyEvidenceGraph(workspace);
    const activeReports = (workspace.goldenReports ?? []).filter(r => !r.deletedAt);
    const confirmedLinks = (workspace.relationships ?? []).filter(r => !r.deletedAt && r.status === "confirmed");
    const undocumentedLinks = confirmedLinks.filter(r => !r.evidence?.trim());
    const pending = workspace.members.filter(m => m.consentStatus !== "authorized");
    return { intelligence, goldenGraph, workflowGraph, combined, activeReports, confirmedLinks, undocumentedLinks, pending };
  }, [workspace, mindprints]);
  const cards = [
    ["Authorized member profiles", summary.intelligence.evidenced, "Members with eligible professional evidence"],
    ["Golden Reports", summary.activeReports.length, "Uploaded reports, not necessarily verified"],
    ["Confirmed workflow links", summary.confirmedLinks.length, "Recorded role dependencies"],
    ["Links needing source notes", summary.undocumentedLinks.length, "Confirm evidence before relying on these links"],
  ] as const;
  return <section className="space-y-6" aria-label="Company evidence quality">
    <div><h2 className="text-2xl">Scientific Evidence &amp; Quality</h2>
      <p className="mt-2 max-w-3xl text-sm text-fg-muted">Audit the coverage and provenance behind organizational insights. Counts describe recorded evidence, not psychological accuracy or a probability that a claim is true.</p></div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, note]) =>
      <article key={label} className="border border-line bg-panel-2 p-4"><div className="text-xs text-fg-muted">{label}</div>
        <div className="mt-2 text-3xl text-amber">{value}</div><p className="mt-2 text-xs text-fg-dim">{note}</p></article>)}</div>
    <div className="border border-line bg-panel-2 p-4"><h3 className="font-semibold">Combined evidence graph</h3><p className="mt-2 text-sm text-fg-muted">{summary.combined.graph.evidence.length} source records · {summary.combined.graph.findings.length} hypotheses · {summary.combined.graph.connections.length} workflow connections · {summary.combined.graph.decisions.length} decisions · {summary.combined.graph.outcomes.length} measured outcomes</p><p className="mt-2 text-xs text-fg-muted">{summary.combined.errors.length === 0 ? "No graph reference errors detected" : `${summary.combined.errors.length} graph reference issue(s) require review`}</p>{summary.combined.errors.map((error,i) => <p key={i} className="mt-1 text-xs text-amber">{error}</p>)}</div>
    {summary.pending.length > 0 && <div className="border-l-2 border-amber/60 pl-4 text-sm text-fg-muted">
      {summary.pending.length} member(s) do not have authorized report inclusion. Their private scan content is excluded from company evidence.</div>}
    <div className="space-y-3"><h3 className="text-lg">Golden Report provenance</h3>
      {!summary.activeReports.length && <p className="text-sm text-fg-muted">No Golden Report uploaded. Add one from Company Setup.</p>}
      {summary.activeReports.map(report => <article key={report.id} className="border border-line p-4">
        <div className="font-medium">{report.title}</div><p className="mt-1 text-xs text-fg-muted">Version {report.version} · {report.findings.length} findings · {report.leaks.length} identified leaks</p>
        <p className="mt-2 text-xs text-fg-dim">Imported findings require source review; keyword overlaps alone do not prove causes.</p>
      </article>)}</div>
    <div className="space-y-3"><h3 className="text-lg">Recorded workflow relationships</h3>
      <p className="text-xs text-fg-muted">Only explicitly recorded company links appear here. Source notes support a recorded workflow relationship, not assumptions about personal compatibility.</p>
      {summary.workflowGraph.connections.map(link => { const source = summary.workflowGraph.evidence.find(e => link.evidenceIds.includes(e.id)); const from = workspace.members.find(m => m.id === link.fromRoleId); const to = workspace.members.find(m => m.id === link.toRoleId); return <article key={link.id} className="border border-line p-3"><p className="text-sm">{from?.role || from?.name || "Role"} → {to?.role || to?.name || "Role"}</p><p className="mt-1 text-xs text-fg-muted">{link.kind.replaceAll("_", " ")} · {link.confirmed ? "Documented" : "Unverified"}</p>{source && <p className="mt-2 text-xs text-fg-muted">Source note: {source.excerpt}</p>}</article>; })}
      {summary.workflowGraph.excluded.map(item => <p key={item.id} className="text-xs text-amber">Needs review: {item.id} · {item.reason}</p>)}
    </div>
    <div className="space-y-3"><h3 className="text-lg">Golden Report findings awaiting verification</h3>
      <p className="text-xs text-fg-muted">{summary.goldenGraph.findings.length} report-derived hypotheses. A report excerpt is evidence of what the report says, not independent confirmation of the finding.</p>
      {summary.goldenGraph.findings.slice(0, 20).map(f => <article key={f.id} className="border border-line p-3"><p className="text-sm">{f.statement}</p><p className="mt-1 text-xs text-amber">Hypothesis · source review required</p>{f.supportingEvidenceIds.map(id => { const e = summary.goldenGraph.evidence.find(x => x.id === id); return e && <p key={id} className="mt-1 text-xs text-fg-muted">{e.sourceLabel}: {e.excerpt}</p>; })}</article>)}
    </div>
    <div className="space-y-3"><h3 className="text-lg">Cited observations from authorized profiles</h3>
      {workspace.members.filter(m => m.consentStatus === "authorized" && m.mindprintId).map(member => {
        const scan = mindprints.find(mp => mp.id === member.mindprintId);
        if (!scan) return null;
        const observations = citeMindprint(scan);
        const coverage = evidenceCoverage(scan);
        return <article key={member.id} className="border border-line p-4"><h4 className="font-medium">{member.name}</h4>
          <p className="mt-1 text-xs text-fg-muted">{coverage.cited} cited of {coverage.total} observations · {coverage.coveragePercent}% source coverage · {coverage.needsSource} need verification</p>
          <div className="mt-3 space-y-3">{observations.slice(0, 15).map(o => <div key={o.observationId} className="border-t border-line pt-3 text-sm">
            <p>{o.statement || "Recorded observation"}</p><p className="mt-1 text-xs text-fg-muted">{o.status === "source-backed" ? "Source-backed" : "Needs source verification"}</p>
            {o.citations.map(s => <div key={s.sourceId} className="mt-2 border-l-2 border-amber/40 pl-3 text-xs text-fg-muted"><p>{s.sourceName} · {s.sourceDate}</p><blockquote className="mt-1">{s.excerpt}</blockquote>{s.sourceUrl && (s.sourceUrl.startsWith("https://") || s.sourceUrl.startsWith("http://")) && <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-amber underline">View original source</a>}</div>)}
          </div>)}</div>
        </article>;
      })}
      {!workspace.members.some(m => m.consentStatus === "authorized" && m.mindprintId) && <p className="text-sm text-fg-muted">No authorized profiles linked yet.</p>}
    </div>
    <div className="border border-line p-4"><h3 className="text-lg">Evidence interpretation rules</h3>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-fg-muted">
        <li>Source-backed observations must be separated from hypotheses.</li>
        <li>Contradictory or missing evidence must remain visible.</li>
        <li>Operational relationships must not become employee personality rankings.</li>
        <li>Private life circumstances must never be inferred from workplace writing.</li>
        <li>Scenario arithmetic is not a validated forecast.</li>
      </ul></div>
  </section>;
}

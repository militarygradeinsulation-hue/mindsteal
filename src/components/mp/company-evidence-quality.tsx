import { useMemo } from "react";
import type { CompanyWorkspace, Mindprint } from "@/lib/mindprint/types";
import { deriveCompany } from "@/lib/mindprint/company";

/** Evidence quality review; no inferred employee ranking or hidden private context. */
export function CompanyEvidenceQuality({ workspace, mindprints }: { workspace: CompanyWorkspace; mindprints: Mindprint[] }) {
  const summary = useMemo(() => {
    const intelligence = deriveCompany(workspace, mindprints);
    const activeReports = (workspace.goldenReports ?? []).filter(r => !r.deletedAt);
    const confirmedLinks = (workspace.relationships ?? []).filter(r => !r.deletedAt && r.status === "confirmed");
    const undocumentedLinks = confirmedLinks.filter(r => !r.evidence?.trim());
    const pending = workspace.members.filter(m => m.consentStatus !== "authorized");
    return { intelligence, activeReports, confirmedLinks, undocumentedLinks, pending };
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
    {summary.pending.length > 0 && <div className="border-l-2 border-amber/60 pl-4 text-sm text-fg-muted">
      {summary.pending.length} member(s) do not have authorized report inclusion. Their private scan content is excluded from company evidence.</div>}
    <div className="space-y-3"><h3 className="text-lg">Golden Report provenance</h3>
      {!summary.activeReports.length && <p className="text-sm text-fg-muted">No Golden Report uploaded. Add one from Company Setup.</p>}
      {summary.activeReports.map(report => <article key={report.id} className="border border-line p-4">
        <div className="font-medium">{report.title}</div><p className="mt-1 text-xs text-fg-muted">Version {report.version} · {report.findings.length} findings · {report.leaks.length} identified leaks</p>
        <p className="mt-2 text-xs text-fg-dim">Imported findings require source review; keyword overlaps alone do not prove causes.</p>
      </article>)}</div>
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

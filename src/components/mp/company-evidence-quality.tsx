import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import { deriveCompany } from "@/lib/mindprint/company";
import type { CompanyWorkspace, Mindprint } from "@/lib/mindprint/types";

const LIMITATIONS = [
  "Public professional writing is a sample of self-presentation, not a record of private behavior or internal performance.",
  "Confidence values are model estimates from evidence counts and agreement; they are not statistically calibrated probabilities.",
  "Small, self-selected samples cannot represent the whole company; unlinked or unauthorized members are excluded.",
  "Golden Report findings are imported as provided by their source; MINDPRINT does not independently verify their figures.",
  "Patterns describe correlation in observed language only; they do not establish causation, compatibility or future outcomes.",
];

export function CompanyEvidenceQuality({ workspace, mindprints }: { workspace: CompanyWorkspace; mindprints: Mindprint[] }) {
  const d = useMemo(() => deriveCompany(workspace, mindprints), [workspace, mindprints]);
  const reports = (workspace.goldenReports ?? []).filter(r => !r.deletedAt);
  const confirmed = (workspace.relationships ?? []).filter(l => !l.deletedAt && l.status === "confirmed");
  const missingNotes = confirmed.filter(l => !l.evidence?.trim() && !l.notes?.trim());
  const pending = workspace.members.filter(m => m.consentStatus === "pending");
  const name = (id: string) => workspace.members.find(m => m.id === id)?.name ?? "Unknown member";
  const cards: [string, number, string][] = [
    ["Authorized evidenced profiles", d.evidenced, `of ${workspace.members.length} members`],
    ["Golden Reports", reports.length, "active imports"],
    ["Confirmed workflow relationships", confirmed.length, "owner-confirmed"],
    ["Confirmed links missing evidence notes", missingNotes.length, "need documentation"],
  ];
  return <section aria-labelledby="eq-title" className="min-w-0 space-y-6">
    <div><h2 id="eq-title" className="text-xl">Evidence quality</h2><p className="text-sm text-fg-muted">How much the company view rests on authorized, documented evidence.</p></div>
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, hint]) =>
      <li key={label} className="glass min-w-0 rounded-lg border border-line p-4"><p className="font-mono text-[11px] uppercase tracking-wider text-fg-dim">{label}</p><p className="mt-2 text-3xl text-amber" aria-label={`${label}: ${value}`}>{value}</p><p className="text-xs text-fg-muted">{hint}</p></li>)}</ul>
    {pending.length > 0 && <div role="alert" className="flex gap-3 rounded-lg border border-amber/50 bg-amber/10 p-4 text-sm"><AlertTriangle className="h-5 w-5 shrink-0 text-amber" aria-hidden /><p className="min-w-0">Consent pending for {pending.length} member(s): {pending.map(m => m.name).join(", ")}. Their scans are excluded until authorized.</p></div>}
    <div className="space-y-2"><h3 className="text-lg">Golden Report provenance</h3>
      {!reports.length ? <p className="text-sm text-fg-muted">No Golden Reports imported.</p> :
        <ul className="space-y-2">{reports.map(r => <li key={r.id} className="min-w-0 rounded-lg border border-line p-3 text-sm">
          <p className="truncate font-medium">{r.title}</p>
          <p className="break-words font-mono text-xs text-fg-dim">{r.fileName} · {r.format.toUpperCase()} · v{r.version} · uploaded {new Date(r.uploadedAt).toLocaleDateString()}{r.companyName ? ` · ${r.companyName}` : ""}</p>
          <p className="text-xs text-fg-muted">{r.findings.length} findings ({r.findings.filter(f => f.verified).length} marked verified by source) · {r.leaks.length} leaks</p>
        </li>)}</ul>}
    </div>
    {missingNotes.length > 0 && <div className="space-y-2"><h3 className="text-lg">Confirmed links without evidence notes</h3><ul className="space-y-1 text-sm text-fg-muted">{missingNotes.map(l => <li key={l.id} className="break-words">{name(l.fromMemberId)} → {name(l.toMemberId)} · {l.type.replace("_", " ")}</li>)}</ul></div>}
    <div className="space-y-2"><h3 className="text-lg">Scientific limitations</h3><ol className="list-decimal space-y-1 pl-5 text-sm text-fg-muted">{LIMITATIONS.map(t => <li key={t}>{t}</li>)}</ol></div>
  </section>;
}

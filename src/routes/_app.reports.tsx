import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FileText, FileQuestion } from "lucide-react";
import { ConfidenceBadge, PageHeader, Panel, btnGhost, btnPrimary, inputCls, useAllModels } from "@/components/mp/kit";
import { audit, setState, uid, useStore } from "@/lib/mindprint/store";
import { toast } from "sonner";
import { addReportVersion, reportFormat, type ReportFormat } from "@/lib/mindprint/reports";
import { reportReadinessWarning } from "@/lib/mindprint/report-research-readiness";
import { ResearchReadinessPanel } from "@/components/mp/research-readiness-panel";
import { useReportRegeneration } from "@/lib/mindprint/use-report-regeneration";
import { vaultAskReportUrl } from "@/lib/mindprint/report-chat-context";

export const Route = createFileRoute("/_app/reports")({
  validateSearch: (s: Record<string, unknown>): { mp?: string } => ({ mp: typeof s.mp === "string" ? s.mp : undefined }),
  head: () => ({
    meta: [
      { title: "Reports — MINDPRINT" },
      { name: "description", content: "Versioned, print-ready MINDPRINT Intelligence Reports." },
      { property: "og:title", content: "MINDPRINT Intelligence Reports" },
      { property: "og:description", content: "Generate, regenerate and print executive intelligence reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reports,
});

function Reports() {
  const all = useAllModels();
  const reports = useStore((s) => s.reports);
  const navigate = useNavigate();
  const { regenerating, regenerate } = useReportRegeneration();
  const { mp: mpFilter } = Route.useSearch();
  const sel = mpFilter ?? all[0]?.mp.id ?? "";
  const setSel = (id: string) => void navigate({ to: "/reports", search: { mp: id } });
  const gen = (mpId: string, format: ReportFormat) => {
    const x = all.find((a) => a.mp.id === mpId); if (!x) { toast.error("Select a Mindprint before generating a report."); return; }
    const warning = reportReadinessWarning(x.mp, format);
    if (warning && !window.confirm(warning)) return;
    const id = uid("rep");
    setState((s) => addReportVersion(s, { id, mindprintId: mpId, format, now: new Date().toISOString(), overall: x.m.overall.score, evidenceCount: x.m.evidenceCount }));
    audit(format === "quick" ? "Generated quick report" : "Generated report", x.mp.subject.name); navigate({ to: "/reports/$id", params: { id } });
  };
  return (
    <div>
      <PageHeader eyebrow="Reporting" title="Intelligence Reports" description="Every saved version opens in the unified Aetheris design. Previous evidence and report identifiers remain unchanged." actions={<><select className={inputCls + " w-full sm:w-56"} value={sel || all[0]?.mp.id || ""} onChange={(e) => setSel(e.target.value)} aria-label="Mindprint">{all.map(({ mp }) => <option key={mp.id} value={mp.id}>{mp.subject.name}</option>)}</select><button className={btnPrimary} disabled={!all.length || !!regenerating} onClick={() => gen(sel || all[0]?.mp.id || "", "quick")}>Quick Report</button><button className={btnGhost} disabled={!all.length || !!regenerating} onClick={() => gen(sel || all[0]?.mp.id || "", "full")}>Full Report</button><button className={btnGhost} disabled={!all.length || !!regenerating} onClick={() => gen(sel || all[0]?.mp.id || "", "intel")}>Intel Report</button></>} />
      {all.find(x => x.mp.id === (sel || all[0]?.mp.id)) && <ResearchReadinessPanel mp={all.find(x => x.mp.id === (sel || all[0]?.mp.id))!.mp} compact />}
      <Panel title="Version history" eyebrow="MINDPRINT / INTELLIGENCE ARCHIVE">
        <div className="space-y-2">
          {mpFilter && <Link to="/reports" search={{}} className="inline-block text-xs text-amber underline">Show all report versions</Link>}
          {reports.filter(r => !mpFilter || r.mindprintId === mpFilter).map((r) => {
            const x = all.find((a) => a.mp.id === r.mindprintId);
            if (!x) return null;
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-3 border border-white/50 bg-black px-4 py-3 font-mono text-xs transition-colors hover:bg-[#111] hover:border-white">
                <FileText className="h-4 w-4 text-amber" />
                <Link to="/reports/$id" params={{ id: r.id }} className="font-medium hover:text-amber">{x.mp.subject.name} — v{r.version}</Link>
                <span className="border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-amber">{reportFormat(r) === "quick" ? "Quick Report" : reportFormat(r) === "intel" ? "Intel Report" : "Full Report"}</span>
                <span className="font-mono text-xs text-fg-dim">{(r.updatedAt ?? r.createdAt).slice(0, 16).replace("T", " ")} UTC</span>
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  <a href={vaultAskReportUrl(r.id, "")} className="inline-flex items-center gap-1 border border-[#9e6945] px-2 py-1 text-xs text-[#e2a277] hover:bg-[#28190f]" aria-label={"Ask this report about " + x.mp.subject.name}><FileQuestion className="h-3.5 w-3.5" />Ask This Report</a>
                  {r.overall ? <ConfidenceBadge score={r.overall} /> : null}<button type="button" className="text-xs text-amber hover:underline disabled:opacity-50" disabled={!!regenerating} aria-busy={regenerating === r.id} aria-label={`Regenerate report for ${x.mp.subject.name}, version ${r.version}`} title="Rebuild this report from saved evidence" onClick={async () => { if (await regenerate(r.id)) navigate({ to: "/reports/$id", params: { id: r.id } }); }}>{regenerating === r.id ? "Regenerating…" : "Regenerate"}</button></span>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}


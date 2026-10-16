import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { ConfidenceBadge, PageHeader, Panel, btnPrimary, inputCls, useAllModels } from "@/components/mp/kit";
import { audit, setState, uid, useStore } from "@/lib/mindprint/store";
import { useState } from "react";

export const Route = createFileRoute("/_app/reports")({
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
  const [sel, setSel] = useState(all[0]?.mp.id ?? "");
  const gen = (mpId: string) => {
    const x = all.find((a) => a.mp.id === mpId); if (!x) return;
    const id = uid("rep");
    setState((s) => ({ ...s, reports: [{ id, mindprintId: mpId, version: s.reports.filter((r) => r.mindprintId === mpId).length + 1, createdAt: new Date().toISOString(), overall: x.m.overall.score, evidenceCount: x.m.evidenceCount }, ...s.reports] }));
    audit("Generated report", x.mp.subject.name); navigate({ to: "/reports/$id", params: { id } });
  };
  return (
    <div>
      <PageHeader eyebrow="Reporting" title="Intelligence Reports" description="Every saved version opens in the unified Aetheris design. Previous evidence and report identifiers remain unchanged." actions={<><select className={inputCls + " w-56"} value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Mindprint">{all.map(({ mp }) => <option key={mp.id} value={mp.id}>{mp.subject.name}</option>)}</select><button className={btnPrimary} onClick={() => gen(sel)}>Generate report</button></>} />
      <Panel title="Version history" eyebrow="MINDPRINT / INTELLIGENCE ARCHIVE">
        <div className="space-y-2">
          {reports.map((r) => {
            const x = all.find((a) => a.mp.id === r.mindprintId);
            if (!x) return null;
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-3 border border-white/50 bg-black px-4 py-3 font-mono text-xs transition-colors hover:bg-[#111] hover:border-white">
                <FileText className="h-4 w-4 text-amber" />
                <Link to="/reports/$id" params={{ id: r.id }} className="font-medium hover:text-amber">{x.mp.subject.name} — v{r.version}</Link>
                <span className="font-mono text-xs text-fg-dim">{r.createdAt.slice(0, 16).replace("T", " ")} UTC</span>
                <span className="ml-auto flex items-center gap-2">{r.overall ? <ConfidenceBadge score={r.overall} /> : null}<button className="text-xs text-amber hover:underline" onClick={() => gen(r.mindprintId)}>Regenerate</button></span>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}

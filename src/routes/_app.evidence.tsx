import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { EvidenceCard, ObsBadge, PageHeader, inputCls, useAllModels } from "@/components/mp/kit";
import { SOURCE_LABEL } from "@/lib/mindprint/adapters";
import { EVIDENCE_CATEGORIES, type EvidenceRecord, type Mindprint } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/evidence")({
  validateSearch: (s: Record<string, unknown>): { mp?: string } => ({ mp: typeof s.mp === "string" ? s.mp : undefined }),
  head: () => ({
    meta: [
      { title: "Evidence Ledger — MINDPRINT" },
      { name: "description", content: "Every extracted signal with source tracing, weights and confidence." },
      { property: "og:title", content: "MINDPRINT Evidence Ledger" },
      { property: "og:description", content: "Filter and trace every evidence record to its original source." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Ledger,
});

function Ledger() {
  const { mp: mpFilter } = Route.useSearch();
  const all = useAllModels();
  const navigate = Route.useNavigate(); const who = mpFilter ?? "all"; const setWho = (id: string) => { setOpen(null); void navigate({ search: { mp: id === "all" ? undefined : id } }); }; const [cat, setCat] = useState("all"); const [obs, setObs] = useState("all"); const [src, setSrc] = useState("all"); const [q, setQ] = useState("");
  const [open, setOpen] = useState<{ e: EvidenceRecord; mp: Mindprint } | null>(null);
  const rows = useMemo(() => all.flatMap(({ mp }) => mp.evidence.map((e) => ({ e, mp })))
    .filter(({ e, mp }) => (who === "all" || mp.id === who) && (cat === "all" || e.category === cat) && (obs === "all" || e.observationType === obs) && (src === "all" || e.sourceType === src) && (!q || e.rawExcerpt.toLowerCase().includes(q.toLowerCase()) || e.normalizedSignal.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.e.date.localeCompare(a.e.date)), [all, who, cat, obs, src, q]);
  const sources = Array.from(new Set(all.flatMap(({ mp }) => mp.evidence.map((e) => e.sourceType))));
  const sel = "rounded-sm border border-line-strong bg-panel-2 px-2 py-1.5 text-sm";

  return (
    <div>
      <PageHeader eyebrow="Evidence Ledger" title="Every conclusion, traced" description="Observed = published by the subject and retrieved from source. User-provided = pasted or uploaded by you. Inferred = derived, never shown as fact." />
      <div className="mb-4 flex flex-wrap gap-2">
        <input className={cn(inputCls, "max-w-xs")} placeholder="Search excerpts or signals" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={sel} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Person"><option value="all">All people</option>{all.map(({ mp }) => <option key={mp.id} value={mp.id}>{mp.subject.name}</option>)}</select>
        <select className={sel} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="all">All categories</option>{EVIDENCE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <select className={sel} value={obs} onChange={(e) => setObs(e.target.value)} aria-label="Observation type"><option value="all">All observation types</option><option value="observed">Observed</option><option value="user_provided">User-provided</option><option value="inferred">Inferred</option></select>
        <select className={sel} value={src} onChange={(e) => setSrc(e.target.value)} aria-label="Source"><option value="all">All sources</option>{sources.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</select>
        <span className="self-center font-mono text-xs text-fg-dim">{rows.length} records</span>
      </div>
      <div className="overflow-x-auto rounded-md border border-line bg-panel">
        <table className="w-full text-sm">
          <thead><tr className="eyebrow border-b border-line text-left"><th className="p-3 font-normal">Date</th><th className="p-3 font-normal">Subject</th><th className="p-3 font-normal">Excerpt</th><th className="p-3 font-normal">Signal</th><th className="p-3 font-normal">Category</th><th className="p-3 font-normal">Type</th><th className="p-3 font-normal">Conf.</th></tr></thead>
          <tbody>
            {rows.slice(0, 200).map(({ e, mp }) => (
              <tr key={mp.id + e.id} className="cursor-pointer border-b border-line hover:bg-amber/5" onClick={() => setOpen({ e, mp })} tabIndex={0} onKeyDown={(k) => k.key === "Enter" && setOpen({ e, mp })}>
                <td className="p-3 font-mono text-xs text-fg-dim">{e.date.slice(0, 10)}</td>
                <td className="p-3 whitespace-nowrap">{mp.subject.name}</td>
                <td className="max-w-md p-3"><span className="line-clamp-2 text-fg-muted">“{e.rawExcerpt}”</span></td>
                <td className="p-3 text-xs">{e.normalizedSignal}</td>
                <td className="p-3 text-xs capitalize">{e.category}</td>
                <td className="p-3"><ObsBadge t={e.observationType} /></td>
                <td className="p-3 font-mono text-xs">{e.confidence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto border-line bg-panel sm:max-w-lg">
          {open && (<>
            <SheetHeader><div className="eyebrow text-amber">Source trace</div><SheetTitle>{open.e.sourceName}</SheetTitle><SheetDescription>{SOURCE_LABEL[open.e.sourceType]} · {open.e.date}</SheetDescription></SheetHeader>
            <div className="space-y-4 px-4 pb-6">
              <EvidenceCard e={open.e} subject={open.mp.subject.name} />
              <div className="grid grid-cols-2 gap-2 text-xs">{([["Record ID", open.e.id], ["Weight", open.e.weight], ["Recency weight", open.e.recencyWeight], ["Source reliability", open.e.sourceReliability], ["Confidence", open.e.confidence], ["Signals", open.e.signals.join(", ")]] as [string, string | number][]).map(([k, v]) => <div key={k} className="rounded-sm border border-line p-2"><div className="eyebrow">{k}</div><div className="mt-1 break-words font-mono">{v}</div></div>)}</div>
              <div><div className="eyebrow mb-1">Full source text</div><p className="whitespace-pre-wrap rounded-sm border border-line bg-panel-2 p-3 text-xs leading-relaxed text-fg-muted">{open.mp.sources.find((s) => s.id === open.e.sourceId)?.text}</p></div>
              <Link to="/mindprints/$id" params={{ id: open.mp.id }} className="text-sm text-amber underline">Open Mindprint</Link>
            </div>
          </>)}
        </SheetContent>
      </Sheet>
    </div>
  );
}

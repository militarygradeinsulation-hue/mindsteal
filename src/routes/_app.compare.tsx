import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { ConfidenceBadge, Initials, PageHeader, Panel, useAllModels } from "@/components/mp/kit";
import { bridgeStrategy, meetingBrief } from "@/lib/mindprint/generators";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/compare")({
  validateSearch: (s: Record<string, unknown>): { ids?: string } => ({ ids: typeof s.ids === "string" ? s.ids : undefined }),
  head: () => ({
    meta: [
      { title: "Compare Mindprints — MINDPRINT" },
      { name: "description", content: "Compare communication, decision structure, trust and proof preferences across 2–4 people." },
      { property: "og:title", content: "Compare Mindprints" },
      { property: "og:description", content: "Side-by-side patterns with a bridge strategy. No one is ranked better or worse." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Compare,
});

function Compare() {
  const { ids } = Route.useSearch();
  const all = useAllModels();
  const navigate = useNavigate();
  const selected = (ids?.split(",") ?? all.slice(0, 2).map((x) => x.mp.id)).filter((id) => all.some((x) => x.mp.id === id));
  const items = selected.map((id) => all.find((x) => x.mp.id === id)!);
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id].slice(-4);
    navigate({ to: "/compare", search: { ids: next.join(",") } });
  };
  const cols = `grid gap-3`;
  const gridStyle = { gridTemplateColumns: `160px repeat(${Math.max(1, items.length)}, minmax(180px, 1fr))` };

  return (
    <div>
      <PageHeader eyebrow="Compare Mode" title="Different patterns, not better people" description="Select 2–4 Mindprints. Comparisons describe observable differences; no one is ranked." />
      <div className="mb-6 flex flex-wrap gap-2">
        {all.map(({ mp }) => <button key={mp.id} onClick={() => toggle(mp.id)} className={cn("flex items-center gap-2 rounded-sm border px-3 py-1.5 text-sm", selected.includes(mp.id) ? "border-amber bg-amber/10 text-amber" : "border-line-strong text-fg-muted")}>{mp.subject.name}</button>)}
      </div>
      {items.length < 2 ? <p className="text-sm text-fg-muted">Select at least two Mindprints.</p> : (
        <div className="space-y-6">
          <Panel title="Side by side">
            <div className="overflow-x-auto">
              <div className={cols} style={gridStyle}>
                <div />
                {items.map(({ mp, m }) => <div key={mp.id} className="flex items-center gap-2"><Initials name={mp.subject.name} /><div><div className="text-sm font-medium">{mp.subject.name}</div><ConfidenceBadge score={m.overall.score} /></div></div>)}
                <Row label="Communication" items={items.map(({ m }) => m.spectrum.map((s) => s.position < 45 ? s.left : s.position > 55 ? s.right : null).filter(Boolean).join(" · "))} />
                <Row label="Decision structure" items={items.map(({ m }) => <span className="flex flex-wrap items-center gap-1">{m.decisionFlow.slice(1, -1).map((s, i, a) => <span key={s.step} className="flex items-center gap-1">{s.step}{i < a.length - 1 && <ArrowRight className="h-3 w-3 text-amber/60" />}</span>)}</span>)} />
                <Row label="Top trust signals" items={items.map(({ m }) => m.trust.slice(0, 3).map((t) => t.label).join(", "))} />
                <Row label="Proof preferences" items={items.map(({ m }) => m.proof.filter((p) => p.strength > 0).slice(0, 3).map((t) => t.label).join(", "))} />
                <Row label="Meeting approach" items={items.map(({ mp, m }) => meetingBrief(m, mp, "").leadWith[0])} />
                <Row label="Team signals" items={items.map(({ m }) => m.leadership.slice(0, 3).map((l) => l.label).join(", "))} />
              </div>
            </div>
          </Panel>
          <Panel title="Communication spectrum overlay">
            <div className="space-y-5">
              {items[0].m.spectrum.map((d) => (
                <div key={d.key}>
                  <div className="mb-1 flex justify-between text-xs text-fg-muted"><span>{d.left}</span><span>{d.right}</span></div>
                  <div className="relative h-2 rounded-full bg-panel-3">
                    {items.map(({ mp, m }, i) => { const p = m.spectrum.find((x) => x.key === d.key)!.position; return <span key={mp.id} title={mp.subject.name} className="absolute top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-amber bg-background font-mono text-[9px] text-amber" style={{ left: `${p}%`, zIndex: 10 - i }}>{mp.subject.name[0]}</span>; })}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Bridge Strategy" eyebrow="How these styles can work together">
            <div className="space-y-4">
              {items.slice(1).map((b) => (
                <div key={b.mp.id}><div className="eyebrow mb-1 text-amber">{items[0].mp.subject.name} × {b.mp.subject.name}</div>
                  <ul className="space-y-1.5 text-sm">{bridgeStrategy(items[0], b).map((x) => <li key={x}>› {x}</li>)}</ul></div>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}

function Row({ label, items }: { label: string; items: React.ReactNode[] }) {
  return (<>
    <div className="eyebrow border-t border-line pt-3">{label}</div>
    {items.map((x, i) => <div key={i} className="border-t border-line pt-3 text-sm">{x || <span className="text-fg-dim">No clear signal</span>}</div>)}
  </>);
}

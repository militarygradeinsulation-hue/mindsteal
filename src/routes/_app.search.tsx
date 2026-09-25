import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { EvidenceCard, PageHeader, Panel, btnPrimary, inputCls, useAllModels } from "@/components/mp/kit";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/search")({
  head: () => ({
    meta: [
      { title: "Search — MINDPRINT" },
      { name: "description", content: "Search people, companies, phrases, tags and signals with natural-language queries." },
      { property: "og:title", content: "MINDPRINT Search" },
      { property: "og:description", content: "Evidence-backed matching across all Mindprints." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SearchPage,
});

const SIGNAL_DICT: [RegExp, string, string][] = [
  [/evidence[- ]first|data|numbers|metrics/i, "comm.data", "evidence-first / data framing"],
  [/implementation|rollout|adoption/i, "decision.implementation", "implementation"],
  [/risk/i, "risk.cautious", "risk"],
  [/pilot|experiment/i, "risk.experimental", "experimentation"],
  [/hype/i, "friction.hype", "hype skepticism"],
  [/story|narrative/i, "comm.story", "narrative framing"],
  [/autonomy/i, "lead.autonomy", "autonomy"],
  [/hiring|culture/i, "lead.culture", "hiring & culture"],
  [/architecture|systems|integration/i, "think.systems", "systems thinking"],
  [/roi|payback/i, "proof.roi", "ROI"],
];

function SearchPage() {
  const all = useAllModels();
  const [q, setQ] = useState(""); const [run, setRun] = useState("");
  const examples = ["Show people who consistently prefer evidence-first framing", "Who at Halvern Logistics has talked about implementation risk?", "Who is skeptical of hype?", "#freight"];
  const res = useMemo(() => {
    if (!run) return null;
    const company = all.map((x) => x.mp.subject.company).find((c) => run.toLowerCase().includes(c.toLowerCase()) || run.toLowerCase().includes(c.split(" ")[0].toLowerCase()));
    const signals = SIGNAL_DICT.filter(([re]) => re.test(run));
    const tag = run.match(/#(\S+)/)?.[1];
    const pool = all.filter((x) => (!company || x.mp.subject.company === company) && (!tag || x.mp.tags.includes(tag)));
    const people = pool.map(({ mp }) => {
      const ev = signals.length ? mp.evidence.filter((e) => signals.every(([, k]) => e.signals.includes(k)) || signals.some(([, k]) => e.signals.includes(k))) :
        tag ? mp.evidence.slice(0, 2) : mp.evidence.filter((e) => run.toLowerCase().split(/\s+/).some((w) => w.length > 3 && (e.rawExcerpt.toLowerCase().includes(w) || mp.subject.name.toLowerCase().includes(w))));
      return { mp, ev, share: mp.evidence.length ? ev.length / mp.evidence.length : 0 };
    }).filter((x) => x.ev.length).sort((a, b) => b.ev.length - a.ev.length);
    return { company, signals: signals.map((s) => s[2]), tag, people };
  }, [run, all]);

  return (
    <div>
      <PageHeader eyebrow="Global search" title="Ask across every Mindprint" description="Queries are parsed into people, companies, tags and signals. Every match returns its evidence." />
      <form onSubmit={(e) => { e.preventDefault(); setRun(q); }} className="flex gap-2">
        <input className={cn(inputCls, "py-3 text-base")} value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Who at Halvern has talked about implementation risk?" /><button className={btnPrimary}><Search className="h-4 w-4" /></button>
      </form>
      <div className="mt-2 flex flex-wrap gap-3">{examples.map((x) => <button key={x} className="text-xs text-fg-muted hover:text-amber" onClick={() => { setQ(x); setRun(x); }}>{x}</button>)}</div>
      {res && (
        <div className="mt-6 space-y-4">
          <div className="font-mono text-xs text-fg-dim">Parsed → company: {res.company ?? "any"} · signals: {res.signals.join(", ") || "keyword"} · tag: {res.tag ?? "none"} · {res.people.length} match(es)</div>
          {res.people.map(({ mp, ev, share }) => (
            <Panel key={mp.id} title={<Link to="/mindprints/$id" params={{ id: mp.id }} className="hover:text-amber">{mp.subject.name} · {mp.subject.company}</Link>} action={<span className="font-mono text-xs text-fg-dim">{ev.length} records · {Math.round(share * 100)}% of evidence</span>}>
              <div className="grid gap-2 md:grid-cols-2">{ev.slice(0, 4).map((e) => <EvidenceCard key={e.id} e={e} />)}</div>
            </Panel>
          ))}
          {!res.people.length && <p className="text-sm text-fg-muted">No evidence-backed matches.</p>}
        </div>
      )}
    </div>
  );
}

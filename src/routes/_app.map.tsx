import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageHeader, Panel, btnGhost, useAllModels } from "@/components/mp/kit";
import { useStore } from "@/lib/mindprint/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/map")({
  head: () => ({
    meta: [
      { title: "Relationship Map — MINDPRINT" },
      { name: "description", content: "Network of Mindprints, companies, shared themes, meetings and opportunities." },
      { property: "og:title", content: "MINDPRINT Relationship Map" },
      { property: "og:description", content: "See how saved people, companies and themes connect." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MapPage,
});

interface N { id: string; label: string; kind: "person" | "company" | "theme"; x: number; y: number; link?: string; meeting?: boolean }

function MapPage() {
  const all = useAllModels();
  const reminders = useStore((s) => s.reminders);
  const navigate = useNavigate();
  const [group, setGroup] = useState(true);
  const [hover, setHover] = useState<string | null>(null);

  const { nodes, edges } = useMemo(() => {
    const W = 1000, H = 620, cx = W / 2, cy = H / 2;
    const companies = Array.from(new Set(all.map((x) => x.mp.subject.company)));
    const nodes: N[] = []; const edges: [string, string, string][] = [];
    companies.forEach((c, i) => {
      const a = (i / companies.length) * Math.PI * 2 - Math.PI / 2;
      const r = group ? 210 : 260;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (group) nodes.push({ id: `c:${c}`, label: c, kind: "company", x, y });
      const people = all.filter((p) => p.mp.subject.company === c);
      people.forEach((p, j) => {
        const pa = a + (j - (people.length - 1) / 2) * 0.35;
        const pr = group ? r + 95 : r;
        nodes.push({ id: p.mp.id, label: p.mp.subject.name, kind: "person", x: cx + Math.cos(pa) * pr, y: cy + Math.sin(pa) * pr, link: p.mp.id, meeting: reminders.some((rm) => rm.mindprintId === p.mp.id) });
        if (group) edges.push([`c:${c}`, p.mp.id, "company"]);
      });
    });
    const termCount = new Map<string, string[]>();
    all.forEach(({ mp, m }) => m.attention.terms.slice(0, 10).forEach((t) => termCount.set(t.term, [...(termCount.get(t.term) ?? []), mp.id])));
    const shared = [...termCount.entries()].filter(([, ids]) => ids.length > 1).slice(0, 8);
    shared.forEach(([t, ids], i) => {
      const a = (i / Math.max(1, shared.length)) * Math.PI * 2;
      nodes.push({ id: `t:${t}`, label: t, kind: "theme", x: cx + Math.cos(a) * 90, y: cy + Math.sin(a) * 90 });
      ids.forEach((id) => edges.push([`t:${t}`, id, "theme"]));
    });
    return { nodes, edges };
  }, [all, group, reminders]);
  const pos = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const active = (e: [string, string, string]) => !hover || e[0] === hover || e[1] === hover;

  return (
    <div>
      <PageHeader eyebrow="Relationship Map" title="Connections across your intelligence" actions={<button className={btnGhost} onClick={() => setGroup(!group)}>{group ? "Ungroup" : "Group by account"}</button>} />
      <Panel>
        <svg viewBox="0 0 1000 620" className="h-auto w-full" role="img" aria-label="Relationship network">
          {edges.map((e, i) => { const a = pos[e[0]], b = pos[e[1]]; if (!a || !b) return null; return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e[2] === "theme" ? "var(--gold)" : "var(--amber)"} strokeOpacity={active(e) ? (e[2] === "theme" ? 0.35 : 0.6) : 0.06} strokeDasharray={e[2] === "theme" ? "3 4" : undefined} />; })}
          {nodes.map((n) => (
            <g key={n.id} transform={`translate(${n.x},${n.y})`} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => n.link ? navigate({ to: "/mindprints/$id", params: { id: n.link } }) : n.kind === "company" && navigate({ to: "/accounts/$name", params: { name: n.label } })} className="cursor-pointer">
              {n.kind === "company" && <rect x={-8} y={-8} width={16} height={16} fill="var(--panel-2)" stroke="var(--amber)" />}
              {n.kind === "person" && <circle r={n.meeting ? 11 : 9} fill="var(--bg)" stroke="var(--amber)" strokeWidth={n.meeting ? 2.5 : 1.5} />}
              {n.kind === "theme" && <circle r={4} fill="var(--gold)" />}
              <text y={n.kind === "theme" ? -8 : 24} textAnchor="middle" className={cn("font-mono", n.kind === "theme" ? "text-[10px]" : "text-[12px]")} fill={n.kind === "theme" ? "var(--gold-2)" : "var(--fg)"}>{n.label}</text>
            </g>
          ))}
        </svg>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-fg-muted"><span>□ Company</span><span>○ Person (thick ring = upcoming meeting)</span><span className="text-gold-2">• Shared theme</span></div>
      </Panel>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Star, Pin, Merge, Trash2 } from "lucide-react";
import { ConfidenceBadge, DemoBadge, Empty, PageHeader, PersonLink, btnGhost, btnPrimary, inputCls, useAllModels } from "@/components/mp/kit";
import { SubjectAvatar } from "@/components/mp/avatar";
import { audit, setState, useStore } from "@/lib/mindprint/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/mindprints/")({
  head: () => ({
    meta: [
      { title: "Mindprints — MINDPRINT" },
      { name: "description", content: "All saved Mindprints with folders, tags, favorites and merge controls." },
      { property: "og:title", content: "Mindprints library" },
      { property: "og:description", content: "Browse, organize and merge evidence-backed professional behavioral models." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: List,
});

function List() {
  const all = useAllModels();
  const folders = useStore((s) => s.folders);
  const [q, setQ] = useState(""); const [folder, setFolder] = useState("all"); const [tag, setTag] = useState(""); const [favOnly, setFavOnly] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const tags = Array.from(new Set(all.flatMap((x) => x.mp.tags)));
  const rows = useMemo(() => all.filter(({ mp }) =>
    (!q || `${mp.subject.name} ${mp.subject.company} ${mp.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())) &&
    (folder === "all" || mp.folder === folder) && (!tag || mp.tags.includes(tag)) && (!favOnly || mp.favorite)), [all, q, folder, tag, favOnly]);

  const toggle = (id: string, key: "favorite" | "pinned") => setState((s) => ({ ...s, mindprints: s.mindprints.map((m) => m.id === id ? { ...m, [key]: !m[key] } : m) }));
  const merge = () => {
    const [keep, ...rest] = sel;
    setState((s) => {
      const others = s.mindprints.filter((m) => rest.includes(m.id));
      return { ...s, mindprints: s.mindprints.filter((m) => !rest.includes(m.id)).map((m) => m.id === keep ? { ...m, sources: [...m.sources, ...others.flatMap((o) => o.sources)], evidence: [...m.evidence, ...others.flatMap((o) => o.evidence)], tags: Array.from(new Set([...m.tags, ...others.flatMap((o) => o.tags)])) } : m) };
    });
    audit("Merged Mindprints", keep); toast.success("Merged. Sources and evidence combined; the first selected subject was kept."); setSel([]);
  };
  const del = () => { if (!confirm(`Delete ${sel.length} Mindprint(s) and all underlying source data?`)) return; setState((s) => ({ ...s, mindprints: s.mindprints.filter((m) => !sel.includes(m.id)), notes: s.notes.filter((n) => !sel.includes(n.mindprintId)) })); audit("Deleted Mindprints", sel.join(", ")); setSel([]); toast.success("Deleted with underlying source data."); };

  return (
    <div>
      <PageHeader eyebrow="Library" title="Mindprints" actions={<Link to="/scan" className={btnPrimary}>New Mindprint</Link>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <input className={cn(inputCls, "max-w-xs")} placeholder="Filter by name, company, tag" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={cn(inputCls, "w-auto")} value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Folder"><option value="all">All folders</option>{folders.map((f) => <option key={f}>{f}</option>)}</select>
        <select className={cn(inputCls, "w-auto")} value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag"><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
        <button className={cn(btnGhost, favOnly && "border-amber text-amber")} onClick={() => setFavOnly(!favOnly)}><Star className="h-4 w-4" />Favorites</button>
        {sel.length >= 2 && <button className={btnGhost} onClick={merge}><Merge className="h-4 w-4" />Merge {sel.length}</button>}
        {sel.length >= 2 && sel.length <= 4 && <Link to="/compare" search={{ ids: sel.join(",") }} className={btnGhost}>Compare {sel.length}</Link>}
        {sel.length >= 1 && <button className={cn(btnGhost, "text-danger")} onClick={del}><Trash2 className="h-4 w-4" />Delete</button>}
      </div>
      {!rows.length ? <Empty title="No Mindprints match">Adjust filters or create a new scan.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ mp, m }) => (
            <div key={mp.id} className={cn("min-w-0 rounded-md border bg-panel/80 p-4", sel.includes(mp.id) ? "border-amber" : "border-line")}>
              <div className="flex items-start gap-3">
                <input type="checkbox" aria-label={`Select ${mp.subject.name}`} className="mt-1 accent-[var(--amber)]" checked={sel.includes(mp.id)} onChange={() => setSel((s) => s.includes(mp.id) ? s.filter((x) => x !== mp.id) : [...s, mp.id])} />
                <SubjectAvatar subject={mp.subject} />
                <div className="min-w-0 flex-1"><PersonLink mp={mp} /><div className="truncate text-xs text-fg-dim">{mp.subject.role} · {mp.subject.company}</div></div>
                <button aria-label="Favorite" onClick={() => toggle(mp.id, "favorite")}><Star className={cn("h-4 w-4", mp.favorite ? "fill-amber text-amber" : "text-fg-dim")} /></button>
                <button aria-label="Pin" onClick={() => toggle(mp.id, "pinned")}><Pin className={cn("h-4 w-4", mp.pinned ? "text-amber" : "text-fg-dim")} /></button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ConfidenceBadge score={m.overall.score} />
                <span className="font-mono text-[11px] text-fg-dim">{m.evidenceCount} signals · {m.sourceTypes.length} source types</span>
                {mp.demo && <DemoBadge />}
              </div>
              <div className="mt-3 flex flex-wrap gap-1">{mp.folder && <span className="rounded-sm bg-panel-3 px-1.5 py-0.5 text-[11px]">{mp.folder}</span>}{mp.tags.map((t) => <span key={t} className="rounded-sm border border-line px-1.5 py-0.5 text-[11px] text-fg-muted">#{t}</span>)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

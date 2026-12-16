import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader, Panel, Stat, btnGhost, btnPrimary, inputCls, useAllModels } from "@/components/mp/kit";
import { GraphCanvas, type CanvasHandle } from "@/components/mp/graph-canvas";
import { audit, setState, uid, useStore } from "@/lib/mindprint/store";
import { RELATION_TYPES, buildGraph, explainHop, findPath, layout, neighborhood, upcoming, type Graph, type GraphNode } from "@/lib/mindprint/graph";

import type { Mindprint, Relationship } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";
import { personContext, comparePeople, type PersonContext } from "@/lib/mindprint/relationship-context";
import { RelationshipContextPanel, PairDetails } from "@/components/mp/relationship-context-panel";

export const Route = createFileRoute("/_app/map")({
  validateSearch: (s: Record<string, unknown>): { mp?: string } => ({ mp: typeof s.mp === "string" ? s.mp : undefined }),
  head: () => ({
    meta: [
      { title: "Relationship Map — MINDPRINT" },
      { name: "description", content: "Evidence-backed map of saved people, their companies, shared topics, upcoming meetings and the links you record." },
      { property: "og:title", content: "MINDPRINT Relationship Intelligence Map" },
      { property: "og:description", content: "See factual affiliations, shared topics and your recorded links — nothing inferred." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MapPage,
});

type Kinds = { person: boolean; company: boolean; theme: boolean };

function MapPage() {
  const { mp: mpFilter } = Route.useSearch();
  const all = useAllModels();
  const reminders = useStore((s) => s.reminders);
  const rels = useStore((s) => s.relationships ?? []);
  const mpById = useMemo(() => new Map(all.map((x) => [x.mp.id, x.mp])), [all]);

  const contexts = useMemo(() => all.filter(({mp}) => !mp.demo).map(({mp}) => personContext(mp)), [all]);
  const contextById = useMemo(() => new Map(contexts.map(p=>[p.id,p])),[contexts]);
  const graph = useMemo(() => buildGraph(
    all.map(({ mp, m }) => ({ id: mp.id, name: mp.subject.name, company: contextById.get(mp.id)?.company ?? "", terms: m.attention.terms.map((t) => t.term).filter(t => !/^(?:linkedin|profile|website|company|business|people|work|experience)$/i.test(t)) })),
    rels, reminders,
  ), [all, rels, reminders, contextById]);
  // Layout ignores explicit links so adding one doesn't reshuffle the whole map.
  const pos = useMemo(() => layout({ ...graph, edges: graph.edges.filter((e) => e.kind !== "explicit") }), [graph.nodes.length, all]); // eslint-disable-line react-hooks/exhaustive-deps

  const [view, setView] = useState<"map" | "list">("map");
  useEffect(() => { if (window.innerWidth < 640) setView("list"); }, []);
  const [q, setQ] = useState("");
  const [kinds, setKinds] = useState<Kinds>({ person: true, company: true, theme: true });
  const [meetingOnly, setMeetingOnly] = useState(false);
  const [connectedOnly, setConnectedOnly] = useState(false);
  const [account, setAccount] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; hops: 1 | 2 } | null>(null);
  const routePerson = mpFilter && graph.byId.has("p:" + mpFilter) ? "p:" + mpFilter : null;
  useEffect(() => { if (routePerson) { setSelected(routePerson); setFocus({id: routePerson, hops: 1}); } else { setSelected(null); setFocus(null); } }, [routePerson]);
  const [pathFrom, setPathFrom] = useState("");
  const [pathTo, setPathTo] = useState("");
  const canvas = useRef<CanvasHandle>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);

  const visible = useMemo(() => {
    let ids = new Set(graph.nodes.filter((n) => kinds[n.kind]).map((n) => n.id));
    if (account) {
      const keep = new Set(neighborhood(graph.edges, account, 1));
      for (const id of [...keep]) if (id.startsWith("p:")) neighborhood(graph.edges, id, 1).forEach((x) => keep.add(x));
      ids = new Set([...ids].filter((id) => keep.has(id)));
    }
    if (meetingOnly) {
      const keep = new Set<string>();
      for (const n of graph.nodes) if (n.meetings > 0) neighborhood(graph.edges, n.id, 1).forEach((x) => keep.add(x));
      ids = new Set([...ids].filter((id) => keep.has(id)));
    }
    if (focus) { const nb = neighborhood(graph.edges, focus.id, focus.hops); ids = new Set([...ids].filter((id) => nb.has(id))); }
    if (connectedOnly) {
      const linked = new Set(graph.edges.filter((e) => ids.has(e.a) && ids.has(e.b)).flatMap((e) => [e.a, e.b]));
      ids = new Set([...ids].filter((id) => linked.has(id)));
    }
    return ids;
  }, [graph, kinds, account, meetingOnly, connectedOnly, focus]);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase(); if (!s) return null;
    return new Set(graph.nodes.filter((n) => n.label.toLowerCase().includes(s)).map((n) => n.id));
  }, [q, graph]);

  const path = useMemo(() => (pathFrom && pathTo && pathFrom !== pathTo ? findPath(graph.edges, pathFrom, pathTo) : undefined), [graph, pathFrom, pathTo]);
  const comparison = useMemo(() => { const a=contextById.get(pathFrom.slice(2)), b=contextById.get(pathTo.slice(2)); return pathFrom.startsWith("p:") && pathTo.startsWith("p:") && a && b && a.id!==b.id ? comparePeople(a,b,rels) : undefined; }, [contextById,pathFrom,pathTo,rels]);
  const pathEdges = useMemo(() => new Set(path?.map((h) => h.edge.id) ?? []), [path]);
  const lit = matches ?? (path ? new Set(path.flatMap((h) => [h.from, h.to])) : null);

  const people = graph.nodes.filter((n) => n.kind === "person");
  const companies = graph.nodes.filter((n) => n.kind === "company");
  const themes = graph.nodes.filter((n) => n.kind === "theme");
  const endpoints = [...people, ...companies].sort((a, b) => a.label.localeCompare(b.label));
  const futureMeetings = upcoming(reminders).filter((r) => mpById.has(r.mindprintId));
  const explicitCount = graph.edges.filter((e) => e.kind === "explicit").length;
  const sel = selected ? graph.byId.get(selected) ?? null : null;

  const toggle = (k: keyof Kinds) => setKinds((s) => ({ ...s, [k]: !s[k] }));
  const chip = (on: boolean) => cn("rounded-sm border px-3 py-1.5 text-xs font-mono transition-colors", on ? "border-amber text-amber" : "border-line text-fg-muted hover:border-amber/60");

  return (
    <div className="min-w-0">
      <PageHeader eyebrow="Relationship Intelligence" title="Connections across your intelligence"
        description="Explore recorded relationships, common professional context and potential collaborations. Select a person to see the evidence behind each suggestion." />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="People" value={people.length} />
        <Stat label="Companies" value={companies.length} />
        <Stat label="Explicit links" value={explicitCount} hint="Entered by you" />
        <Stat label="Shared themes" value={themes.length} hint="Keywords in 2+ profiles" />
        <Stat label="Upcoming meetings" value={futureMeetings.length} />
      </div>

      {graph.nodes.length === 0 ? (
        <Panel><div className="py-12 text-center"><p className="text-fg-muted">No saved people yet. Run a scan and they'll appear here with their companies.</p><Link to="/mindprints" className={cn(btnPrimary, "mt-4 inline-block")}>Go to Mindprints</Link></div></Panel>
      ) : (<>
        <Panel className="mb-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input className={cn(inputCls, "min-w-0 flex-1 sm:max-w-xs")} placeholder="Search person, company or topic" value={q} aria-label="Search the map"
                onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && matches?.size) setSelected([...matches][0]); }} />
              <select className={cn(inputCls, "w-full sm:w-56")} value={account} onChange={(e) => { setAccount(e.target.value); setFocus(null); }} aria-label="Choose account">
                <option value="">All accounts ({companies.length})</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <div className="flex rounded-sm border border-line" role="group" aria-label="View">
                {(["map", "list"] as const).map((v) => <button key={v} className={cn("px-3 py-1.5 text-xs font-mono uppercase", view === v ? "bg-panel-3 text-amber" : "text-fg-muted")} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className={chip(kinds.person)} aria-pressed={kinds.person} onClick={() => toggle("person")}>○ People {people.length}</button>
              <button className={chip(kinds.company)} aria-pressed={kinds.company} onClick={() => toggle("company")}>□ Companies {companies.length}</button>
              <button className={chip(kinds.theme)} aria-pressed={kinds.theme} onClick={() => toggle("theme")}>• Shared themes {themes.length}</button>
              <button className={chip(meetingOnly)} aria-pressed={meetingOnly} onClick={() => setMeetingOnly(!meetingOnly)}>Upcoming meeting {people.filter((p) => p.meetings).length}</button>
              <button className={chip(connectedOnly)} aria-pressed={connectedOnly} onClick={() => setConnectedOnly(!connectedOnly)}>Connected only</button>
              <span className="ml-auto text-xs text-fg-dim">Showing {visible.size} of {graph.nodes.length}{matches ? ` · ${matches.size} match${matches.size === 1 ? "" : "es"}` : ""}</span>
            </div>
            {focus && <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-fg-muted">Focused on <b className="text-fg">{graph.byId.get(focus.id)?.label}</b> · {focus.hops} hop{focus.hops > 1 ? "s" : ""}</span><button className={chip(false)} onClick={() => setFocus(null)}>Reset focus</button></div>}
          </div>
        </Panel>

        <div className={cn("grid min-w-0 gap-4", sel && "lg:grid-cols-[minmax(0,1fr)_380px]")}>
          <div className="min-w-0">
            {visible.size === 0 ? (
              <Panel><p className="py-10 text-center text-fg-muted">Nothing matches these filters. <button className="text-amber underline" onClick={() => { setKinds({ person: true, company: true, theme: true }); setMeetingOnly(false); setConnectedOnly(false); setAccount(""); setFocus(null); }}>Clear filters</button></p></Panel>
            ) : view === "map" ? (
              <Panel>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <button className={btnGhost} aria-label="Zoom in" onClick={() => canvas.current?.zoomBy(1.25)}>+</button>
                  <button className={btnGhost} aria-label="Zoom out" onClick={() => canvas.current?.zoomBy(0.8)}>−</button>
                  <button className={btnGhost} onClick={() => canvas.current?.fit()}>Fit</button>
                  <button className={btnGhost} onClick={() => canvas.current?.reset()}>Reset</button>
                  <span className="text-xs text-fg-dim">Drag to pan · scroll or pinch to zoom · tap a node for details</span>
                </div>
                <GraphCanvas handle={canvas} graph={graph} pos={pos} visible={visible} lit={lit} pathEdges={pathEdges} selected={selected} onSelect={setSelected} />
                <Legend />
              </Panel>
            ) : (
              <ListView graph={graph} visible={visible} matches={matches} onSelect={setSelected} />
            )}

            <Panel className="mt-4" eyebrow="Connection path" title="How are two entities connected?">
              <div className="grid gap-2 sm:grid-cols-2">
                <select className={inputCls} value={pathFrom} onChange={(e) => setPathFrom(e.target.value)} aria-label="Path from"><option value="">From…</option>{endpoints.map((n) => <option key={n.id} value={n.id}>{n.kind === "company" ? "□ " : "○ "}{n.label}</option>)}</select>
                <select className={inputCls} value={pathTo} onChange={(e) => setPathTo(e.target.value)} aria-label="Path to"><option value="">To…</option>{endpoints.map((n) => <option key={n.id} value={n.id}>{n.kind === "company" ? "□ " : "○ "}{n.label}</option>)}</select>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {[...new Set([pathFrom, pathTo])].filter(id => id.startsWith("p:") && mpById.has(id.slice(2))).map(id => {
                  const person = mpById.get(id.slice(2))!;
                  return <Link key={id} to="/mindprints/$id" params={{ id: person.id }} search={{ view: "brain" }}
                    className="rounded-sm border border-amber/50 px-3 py-2 text-xs text-amber hover:bg-amber/10">
                    Explore {person.subject.name}'s 3D thinking paths
                  </Link>;
                })}
              </div>
              <p className="mt-2 text-xs text-fg-dim">The relationship path above connects different entities; each person's 3D brain maps patterns inside that person's cited professional evidence.</p>
              {comparison && <div className="mt-4 border-t border-line pt-4"><PairDetails pair={comparison}/></div>}
              {path === null && <p className="mt-3 text-sm text-fg-muted">No connection found in your saved evidence. Record a link if you know of one.</p>}
              {path && path.length > 0 && (
                <ol className="mt-3 space-y-2 text-sm">
                  {path.map((h, i) => (
                    <li key={i} className="flex min-w-0 gap-3 rounded-sm border border-line p-3">
                      <span className="font-mono text-xs text-amber">{String(i + 1).padStart(2, "0")}</span>
                      <div className="min-w-0"><span className={cn("mr-2 font-mono text-[10px] uppercase", h.edge.kind === "explicit" ? "text-amber" : "text-fg-dim")}>{h.edge.kind === "explicit" ? "Your link" : h.edge.kind === "affiliation" ? "Affiliation" : "Shared topic"}</span><span className="break-words">{explainHop(h, graph, rels)}</span></div>
                    </li>
                  ))}
                  {path.some((h) => h.edge.kind !== "explicit") && <p className="text-xs text-fg-dim">Affiliation and shared-topic hops show common ground only — they don't mean these people know each other.</p>}
                </ol>
              )}
            </Panel>
          </div>

          {sel && (
            <aside className="fixed inset-x-0 bottom-0 z-40 max-h-[80vh] overflow-y-auto border-t border-line bg-panel p-4 shadow-2xl lg:static lg:z-auto lg:max-h-none lg:border lg:p-0 lg:shadow-none" aria-label={`Details for ${sel.label}`}>
              <DetailPanel key={sel.id} node={sel} graph={graph} mpById={mpById} rels={rels} reminders={futureMeetings} contexts={contexts}
                onClose={() => setSelected(null)} onSelect={setSelected}
                onFocus={(h) => { setFocus({ id: sel.id, hops: h }); setView("map"); }}
                onPathFrom={() => setPathFrom(sel.id)} onPathTo={() => setPathTo(sel.id)} endpoints={endpoints} />
            </aside>
          )}
        </div>
      </>)}
    </div>
  );
}

function Legend() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-fg-muted">
      <span className="flex items-center gap-2"><svg width="14" height="14"><rect x="1" y="1" width="12" height="12" fill="none" stroke="var(--amber)" /></svg>Company</span>
      <span className="flex items-center gap-2"><svg width="14" height="14"><circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--amber)" /></svg>Person (thick ring + dot = upcoming meeting)</span>
      <span className="flex items-center gap-2"><svg width="10" height="10"><circle cx="5" cy="5" r="4" fill="var(--gold-2)" /></svg>Shared topic</span>
      <span className="flex items-center gap-2"><svg width="26" height="6"><line x1="0" y1="3" x2="26" y2="3" stroke="var(--amber)" strokeWidth="2.6" /></svg>Your recorded link</span>
      <span className="flex items-center gap-2"><svg width="26" height="6"><line x1="0" y1="3" x2="26" y2="3" stroke="var(--fg-dim)" /></svg>Works at</span>
      <span className="flex items-center gap-2"><svg width="26" height="6"><line x1="0" y1="3" x2="26" y2="3" stroke="var(--gold-2)" strokeDasharray="4 4" /></svg>Mentions topic</span>
    </div>
  );
}

function ListView({ graph, visible, matches, onSelect }: { graph: Graph; visible: Set<string>; matches: Set<string> | null; onSelect: (id: string) => void }) {
  const groups: [string, GraphNode["kind"]][] = [["People", "person"], ["Companies", "company"], ["Shared topics", "theme"]];
  const degree = (id: string) => graph.edges.filter((e) => e.a === id || e.b === id).length;
  return (
    <Panel>
      <div className="space-y-5">
        {groups.map(([title, kind]) => {
          const ns = graph.nodes.filter((n) => n.kind === kind && visible.has(n.id) && (!matches || matches.has(n.id))).sort((a, b) => a.label.localeCompare(b.label));
          if (!ns.length) return null;
          return (
            <section key={kind}>
              <h3 className="mb-2 font-mono text-xs uppercase text-fg-dim">{title} · {ns.length}</h3>
              <ul className="divide-y divide-line rounded-sm border border-line">
                {ns.map((n) => (
                  <li key={n.id}><button className="flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left hover:bg-panel-3 focus-visible:bg-panel-3 focus-visible:outline-none" onClick={() => onSelect(n.id)}>
                    <span className="w-0 min-w-0 flex-1 truncate">{n.label}</span>
                    {n.meetings > 0 && <span className="font-mono text-[10px] text-amber">MEETING</span>}
                    <span className="font-mono text-xs text-fg-dim">{degree(n.id)} links</span>
                  </button></li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Panel>
  );
}

function DetailPanel({ node, graph, mpById, rels, reminders, endpoints, contexts, onClose, onSelect, onFocus, onPathFrom, onPathTo }: {
  contexts: PersonContext[];
  node: GraphNode; graph: Graph; mpById: Map<string, Mindprint>; rels: Relationship[]; reminders: { id: string; mindprintId: string; title: string; at: string }[];
  endpoints: GraphNode[]; onClose: () => void; onSelect: (id: string) => void; onFocus: (h: 1 | 2) => void; onPathFrom: () => void; onPathTo: () => void;
}) {
  const [editing, setEditing] = useState<Relationship | "new" | null>(null);
  const edges = graph.edges.filter((e) => e.a === node.id || e.b === node.id);
  const other = (e: { a: string; b: string }) => graph.byId.get(e.a === node.id ? e.b : e.a)!;
  const people = edges.filter((e) => e.kind === "affiliation" || e.kind === "theme").map(other).filter((n) => n.kind === "person");
  const company = edges.filter((e) => e.kind === "affiliation").map(other).find((n) => n.kind === "company");
  const topics = edges.filter((e) => e.kind === "theme").map(other).filter((n) => n.kind === "theme");
  const myRels = rels.filter((r) => r.fromId === node.id || r.toId === node.id);
  const mp = node.kind === "person" && node.ref ? mpById.get(node.ref) : undefined;
  const meetings = node.kind === "person" ? reminders.filter((r) => r.mindprintId === node.ref)
    : node.kind === "company" ? reminders.filter((r) => people.some((p) => p.ref === r.mindprintId)) : [];
  const sources = mp?.sources.filter((s) => s.url && /^https?:\/\//.test(s.url)).slice(0, 6) ?? [];
  const nameOf = (id: string) => graph.byId.get(id)?.label ?? "Removed entity";

  const remove = (r: Relationship) => {
    if (!confirm("Delete this relationship?")) return;
    setState((s) => ({ ...s, relationships: (s.relationships ?? []).filter((x) => x.id !== r.id) }));
    audit(`Deleted relationship (${r.type})`, `${nameOf(r.fromId)} — ${nameOf(r.toId)}`);
  };

  const Row = ({ n }: { n: GraphNode }) => <li><button className="w-full min-w-0 truncate text-left text-sm hover:text-amber" onClick={() => onSelect(n.id)}>{n.label}</button></li>;

  return (
    <div className="space-y-5 lg:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase text-fg-dim">{node.kind === "theme" ? "Shared topic" : node.kind}</p>
          <h2 className="break-words font-display text-2xl">{node.label}</h2>
          {mp && <p className="mt-1 text-sm text-fg-muted">{mp.subject.role}{mp.subject.location ? ` · ${mp.subject.location}` : ""}</p>}
        </div>
        <button className={btnGhost} onClick={onClose} aria-label="Close details">✕</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {mp && <Link className={btnPrimary} to="/mindprints/$id" params={{ id: mp.id }}>Open Mindprint</Link>}
        {mp && <Link className={btnGhost} to="/prep" search={{ mp: mp.id }}>Meeting prep</Link>}
        {(node.kind === "company" || company) && <Link className={btnGhost} to="/accounts/$name" params={{ name: node.kind === "company" ? node.label : company!.label }}>Open account</Link>}
        <button className={btnGhost} onClick={() => onFocus(1)}>Focus 1 hop</button>
        <button className={btnGhost} onClick={() => onFocus(2)}>Focus 2 hops</button>
        {node.kind !== "theme" && <><button className={btnGhost} onClick={onPathFrom}>Path from</button><button className={btnGhost} onClick={onPathTo}>Path to</button></>}
      </div>

      {mp && contexts.some(p=>p.id===mp.id) && <RelationshipContextPanel person={contexts.find(p=>p.id===mp.id)!} people={contexts} rels={rels}/>}
      {node.kind === "theme" && <p className="rounded-sm border border-line p-3 text-xs text-fg-muted">A keyword found in the saved evidence of {people.length} people. It shows common ground only — not that they know each other.</p>}
      {company && <Section title="Organization"><ul><Row n={company} /></ul><p className="mt-1 text-xs text-fg-dim">From the saved profile's company field.</p></Section>}
      {node.kind !== "person" && <Section title={node.kind === "company" ? `People at ${node.label}` : "People mentioning this topic"}>{people.length ? <ul className="space-y-1">{people.map((n) => <Row key={n.id} n={n} />)}</ul> : <Empty>None saved.</Empty>}</Section>}
      {node.kind === "person" && <Section title="Shared topics">{topics.length ? <div className="flex flex-wrap gap-2">{topics.map((t) => <button key={t.id} className="rounded-sm border border-line px-2 py-1 font-mono text-xs text-gold-2 hover:border-amber" onClick={() => onSelect(t.id)}>{t.label}</button>)}</div> : <Empty>No keywords shared with other saved people.</Empty>}</Section>}

      <Section title="Upcoming meetings">{meetings.length ? <ul className="space-y-1 text-sm">{meetings.map((r) => <li key={r.id} className="flex min-w-0 justify-between gap-3"><span className="w-0 min-w-0 flex-1 truncate">{r.title}{node.kind === "company" ? ` · ${mpById.get(r.mindprintId)?.subject.name ?? ""}` : ""}</span><span className="font-mono text-xs text-fg-dim">{new Date(r.at).toLocaleDateString()}</span></li>)}</ul> : <Empty>No future meetings scheduled.</Empty>}</Section>

      {node.kind !== "theme" && (
        <Section title="Your recorded links" action={!editing && <button className="text-xs text-amber hover:underline" onClick={() => setEditing("new")}>+ Add link</button>}>
          {editing && <RelForm node={node} endpoints={endpoints} initial={editing === "new" ? null : editing} nameOf={nameOf} onDone={() => setEditing(null)} />}
          {myRels.length ? (
            <ul className="space-y-2">{myRels.map((r) => (
              <li key={r.id} className="rounded-sm border border-line p-3 text-sm">
                <div className="flex min-w-0 items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <button className="break-words text-left font-medium hover:text-amber" onClick={() => onSelect(r.fromId === node.id ? r.toId : r.fromId)}>{nameOf(r.fromId === node.id ? r.toId : r.fromId)}</button>
                    <p className="font-mono text-[10px] uppercase text-fg-dim">{r.type} · <span className={r.status === "confirmed" ? "text-amber" : ""}>{r.status}</span>{r.date ? ` · ${r.date}` : ""}</p>
                  </div>
                  <button className="text-xs text-fg-muted hover:text-amber" onClick={() => setEditing(r)}>Edit</button>
                  <button className="text-xs text-fg-muted hover:text-amber" onClick={() => remove(r)}>Delete</button>
                </div>
                {r.source && <p className="mt-1 break-words text-xs text-fg-muted">Source: {r.source}</p>}
                {r.notes && <p className="mt-1 break-words text-xs text-fg-muted">{r.notes}</p>}
              </li>
            ))}</ul>
          ) : !editing && <Empty>No links recorded. Add one only if you know it to be true.</Empty>}
        </Section>
      )}

      {node.kind === "person" && <Section title="Evidence sources">{sources.length ? <ul className="space-y-1">{sources.map((s) => <li key={s.id} className="flex min-w-0"><a href={s.url} target="_blank" rel="noreferrer" className="w-0 min-w-0 flex-1 truncate text-sm hover:text-amber">{s.name}</a></li>)}</ul> : <Empty>No linked sources on this profile.</Empty>}</Section>}
    </div>
  );
}

function RelForm({ node, endpoints, initial, nameOf, onDone }: { node: GraphNode; endpoints: GraphNode[]; initial: Relationship | null; nameOf: (id: string) => string; onDone: () => void }) {
  const [toId, setToId] = useState(initial ? (initial.fromId === node.id ? initial.toId : initial.fromId) : "");
  const [type, setType] = useState<Relationship["type"]>(initial?.type ?? "knows");
  const [status, setStatus] = useState<Relationship["status"]>(initial?.status ?? "unverified");
  const [source, setSource] = useState(initial?.source ?? "");
  const [date, setDate] = useState(initial?.date ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const save = () => {
    if (!toId || toId === node.id) return;
    const now = new Date().toISOString();
    const base = { type, status, source: source.trim() || undefined, date: date || undefined, notes: notes.trim() || undefined, updatedAt: now };
    if (initial) {
      setState((s) => ({ ...s, relationships: (s.relationships ?? []).map((r) => r.id === initial.id ? { ...r, ...base, fromId: initial.fromId === node.id ? node.id : toId, toId: initial.fromId === node.id ? toId : node.id } : r) }));
      audit(`Edited relationship (${type}, ${status})`, `${node.label} — ${nameOf(toId)}`);
    } else {
      setState((s) => ({ ...s, relationships: [...(s.relationships ?? []), { id: uid("rel"), fromId: node.id, toId, createdAt: now, ...base }] }));
      audit(`Added relationship (${type}, ${status})`, `${node.label} — ${nameOf(toId)}`);
    }
    onDone();
  };
  return (
    <div className="mb-3 space-y-2 rounded-sm border border-amber/50 p-3">
      <label className="block text-xs text-fg-muted">Linked to
        <select className={cn(inputCls, "mt-1")} value={toId} onChange={(e) => setToId(e.target.value)}><option value="">Choose a saved person or company…</option>{endpoints.filter((n) => n.id !== node.id).map((n) => <option key={n.id} value={n.id}>{n.kind === "company" ? "□ " : "○ "}{n.label}</option>)}</select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-fg-muted">Type<select className={cn(inputCls, "mt-1")} value={type} onChange={(e) => setType(e.target.value as Relationship["type"])}>{RELATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
        <label className="block text-xs text-fg-muted">Status<select className={cn(inputCls, "mt-1")} value={status} onChange={(e) => setStatus(e.target.value as Relationship["status"])}><option value="unverified">unverified</option><option value="confirmed">confirmed</option></select></label>
      </div>
      <label className="block text-xs text-fg-muted">Source (optional)<input className={cn(inputCls, "mt-1")} value={source} onChange={(e) => setSource(e.target.value)} placeholder="e.g. Intro email, 12 Mar" /></label>
      <label className="block text-xs text-fg-muted">Date (optional)<input type="date" className={cn(inputCls, "mt-1")} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="block text-xs text-fg-muted">Notes (optional)<textarea className={cn(inputCls, "mt-1")} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="flex gap-2"><button className={btnPrimary} disabled={!toId} onClick={save}>Save link</button><button className={btnGhost} onClick={onDone}>Cancel</button></div>
    </div>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return <section><div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-mono text-xs uppercase text-fg-dim">{title}</h3>{action}</div>{children}</section>;
}
function Empty({ children }: { children: React.ReactNode }) { return <p className="text-sm text-fg-dim">{children}</p>; }

import { useMemo, useState } from "react";
import { contextualFindings, contextBranches, contextSourceCount, explorationQuestion, relatedContext, type Intent, type ContextFinding } from "@/lib/mindprint/adaptive-context";
import type { Mindprint } from "@/lib/mindprint/types";
import { Panel, EvidenceCard, btnGhost, inputCls } from "./kit";

const intents: { id: Intent; label: string }[] = [
  {id:"understand",label:"Understand person"}, {id:"decisions",label:"Explore decisions"},
  {id:"communication",label:"Communication"}, {id:"connections",label:"Common ground"},
  {id:"meeting",label:"Prepare to meet"},
];
const PAGE = 8;
export function AdaptiveContextPanel({ mp }: { mp: Mindprint }) {
  const findings = useMemo(() => contextualFindings(mp), [mp]);
  const [intent,setIntent] = useState<Intent>("understand");
  const [query,setQuery] = useState("");
  const [branch,setBranch] = useState("");
  const [selected,setSelected] = useState<string | null>(null);
  const [history,setHistory] = useState<string[]>([]);
  const [limit,setLimit] = useState(PAGE);
  const branches = useMemo(() => contextBranches(findings,intent,query), [findings,intent,query]);
  const active = branches.find(b => b.label === branch) ?? branches[0];
  const focused = findings.find(f => f.evidence.id === selected);
  const related = useMemo(() => focused ? relatedContext(focused,findings) : [], [focused,findings]);
  const [relatedLimit,setRelatedLimit] = useState(PAGE);
  function reset() { setBranch(""); setSelected(null); setHistory([]); setLimit(PAGE); setRelatedLimit(PAGE); }
  function explore(f: ContextFinding) { if (selected) setHistory(h=>[...h,selected]); setSelected(f.evidence.id); setRelatedLimit(PAGE); }
  if (!findings.length) return null;
  return <Panel eyebrow="Person-first · Existing research" title="Explore this Mindprint">
    <p className="text-sm text-fg-muted">Explore the documented work, reasons and context of {mp.subject.name}. Select an objective or a topic. No new scan is required.</p>
    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Exploration objective">
      {intents.map(item=><button type="button" key={item.id} aria-pressed={intent===item.id} className={btnGhost + (intent===item.id?" border-amber text-amber":"")} onClick={()=>{setIntent(item.id);reset();}}>{item.label}</button>)}
    </div>
    <label className="mt-4 block text-xs text-fg-muted" htmlFor={"context-search-"+mp.id}>Find a topic in saved evidence</label>
    <input id={"context-search-"+mp.id} className={inputCls+" mt-1 w-full"} value={query} onChange={e=>{setQuery(e.target.value);reset();}} placeholder="e.g. customer feedback, project delivery" />
    <p className="mt-2 text-xs text-fg-muted">{findings.length} distinct passages · {contextSourceCount(findings)} cited sources (not necessarily independent)</p>
    {active ? <>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Available evidence topics">
        {branches.map(b=><button type="button" key={b.label} aria-pressed={active.label===b.label} className={btnGhost+(active.label===b.label?" border-amber text-amber":"")} onClick={()=>{setBranch(b.label);setSelected(null);setHistory([]);setLimit(PAGE);}}>{b.label} ({b.rows.length})</button>)}
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {active.rows.slice(0,limit).map(f=><button type="button" key={f.evidence.id} aria-pressed={selected===f.evidence.id} className="min-w-0 rounded-sm border border-line p-3 text-left hover:border-amber aria-pressed:border-amber" onClick={()=>explore(f)}>
          <span className="block text-xs font-medium text-amber">{f.link?.kind ?? f.topic}</span>
          <span className="mt-1 block break-words text-sm">{f.evidence.rawExcerpt}</span>
          <span className="mt-2 block text-xs text-fg-muted">{f.evidence.sourceName}</span>
        </button>)}
      </div>
      {active.rows.length>limit && <button type="button" className={btnGhost+" mt-3"} onClick={()=>setLimit(n=>n+PAGE)}>Show more ({active.rows.length-limit} remaining)</button>}
    </> : <p className="mt-4 text-sm text-fg-muted" role="status">No saved passage matches this search. Try another topic or clear the search.</p>}
    {focused && <section className="mt-5 space-y-3 border border-line p-4" aria-label="Selected evidence and context">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Evidence and context</h3>
        <div className="flex gap-2">
          {history.length>0 && <button type="button" className={btnGhost} onClick={()=>{setSelected(history[history.length-1]);setHistory(h=>h.slice(0,-1));setRelatedLimit(PAGE);}}>Back</button>}
          <button type="button" className={btnGhost} onClick={()=>{setSelected(null);setHistory([]);}}>Close detail</button>
        </div>
      </div>
      <EvidenceCard e={focused.evidence}/>
      {focused.link && <div className="space-y-2 border-l-2 border-amber pl-3">
        <p className="text-sm"><strong>Statement:</strong> {focused.link.statement}</p>
        <p className="text-sm"><strong className="capitalize">{focused.link.kind}:</strong> {focused.link.context}</p>
        <p className="text-xs text-fg-muted">The passage states this relationship. It does not establish a stable personal trait or independently prove causation.</p>
      </div>}
      <div className="border border-line p-3">
        <p className="text-xs font-medium text-amber">Question to explore</p>
        <p className="mt-1 text-sm">{explorationQuestion(focused,intent)}</p>
      </div>
      {related.length>0 && <div className="space-y-2">
        <h4 className="text-sm font-medium">Related passages</h4>
        <p className="text-xs text-fg-muted">Shared specific terms suggest a topic to investigate, not a proven relationship.</p>
        {related.slice(0,relatedLimit).map(r=><button type="button" key={r.finding.evidence.id} className="block w-full border border-line p-3 text-left hover:border-amber" onClick={()=>explore(r.finding)}>
          <span className="block text-xs text-amber">{r.shared.join(" · ")}</span>
          <span className="block break-words text-sm">{r.finding.evidence.rawExcerpt}</span>
          <span className="block text-xs text-fg-muted">{r.finding.evidence.sourceName}</span>
        </button>)}
        {related.length>relatedLimit && <button type="button" className={btnGhost} onClick={()=>setRelatedLimit(n=>n+PAGE)}>More related passages</button>}
      </div>}
    </section>}
  </Panel>;
}

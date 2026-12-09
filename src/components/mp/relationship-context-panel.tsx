import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { comparePeople, relevantPairs, type ContextQuote, type PairContext, type PersonContext } from "@/lib/mindprint/relationship-context";
import type { Relationship } from "@/lib/mindprint/types";
import { inputCls } from "./kit";

function Quote({ quote }: { quote: ContextQuote }) {
  return <div className="mt-2 border-l-2 border-amber/40 pl-3 text-xs leading-5">
    <p className="break-words whitespace-pre-wrap">“{quote.text}”</p>
    {quote.url && /^https?:\/\//i.test(quote.url) ? <a className="break-words text-amber underline" href={quote.url} target="_blank" rel="noreferrer noopener">{quote.source}</a> : <span className="text-fg-muted">{quote.source}</span>}
  </div>;
}

export function PairDetails({ pair }: { pair: PairContext }) {
  return <div className="space-y-3">
    <h3 className="text-sm font-semibold">{pair.a.name} + {pair.b.name}</h3>
    {pair.recorded.map(r => <div key={r.id} className="rounded border border-line p-3 text-sm">
      <p className="font-mono text-xs text-amber">Recorded relationship · {r.status}</p>
      <p>{r.type}{r.date ? " · " + r.date : ""}</p>
      {r.notes && <p className="break-words">{r.notes}</p>}
      {r.source && <p className="text-xs text-fg-muted">Source: {r.source}</p>}
    </div>)}
    {!!pair.documented.length && <div className="rounded border border-line p-3"><p className="text-xs font-semibold text-amber">Published collaboration references · review identity and context</p>
      {pair.documented.map((q,i)=><Quote key={i} quote={q}/>)}
    </div>}
    {pair.a.company && pair.a.company.toLowerCase() === pair.b.company.toLowerCase() && <p className="text-xs text-fg-muted">Both saved profiles list {pair.a.company}. This does not establish an overlapping tenure or personal relationship.</p>}
    {pair.shared.map(s=><details key={s.label} className="rounded border border-line p-3"><summary className="cursor-pointer text-sm">Shared capability: {s.label}</summary>
      <p className="mt-2 text-xs font-semibold">{pair.a.name}</p><Quote quote={s.a}/>
      <p className="mt-2 text-xs font-semibold">{pair.b.name}</p><Quote quote={s.b}/>
    </details>)}
    {pair.opportunities.map(o=><details key={o.title} className="rounded border border-line p-3"><summary className="cursor-pointer text-sm font-medium text-amber">{o.title}</summary>
      <p className="mt-2 text-xs text-fg-muted">Potential collaboration · not an existing relationship</p>
      <p className="mt-2 text-sm">{o.explanation}</p>
      <p className="mt-2 text-xs font-semibold">{pair.a.name} · {o.a.label}</p><Quote quote={o.a.quote}/>
      <p className="mt-2 text-xs font-semibold">{pair.b.name} · {o.b.label}</p><Quote quote={o.b.quote}/>
      <p className="mt-3 text-xs text-fg-muted">Question to validate: {o.question}</p>
    </details>)}
    <div className="flex flex-wrap gap-3 text-xs text-amber"><Link to="/mindprints/$id" params={{id:pair.a.id}}>Open {pair.a.name}'s Mindprint</Link><Link to="/mindprints/$id" params={{id:pair.b.id}}>Open {pair.b.name}'s Mindprint</Link></div>
  </div>;
}

export function RelationshipContextPanel({ person, people, rels }: { person: PersonContext; people: PersonContext[]; rels: Relationship[] }) {
  const [target,setTarget]=useState("");
  const [limit,setLimit]=useState(8);
  const pairs=useMemo(()=>relevantPairs(person,people,rels),[person,people,rels]);
  const comparison=useMemo(()=>{const b=people.find(p=>p.id===target && p.id!==person.id);return b?comparePeople(person,b,rels):undefined;},[person,people,rels,target]);
  return <section className="space-y-3 border-t border-line pt-4">
    <h3 className="font-mono text-xs uppercase text-amber">Relationship intelligence</h3>
    <p className="text-xs text-fg-muted">Recorded links, published collaboration references and source-supported professional capabilities. Opportunities are suggestions to validate.</p>
    <label className="block text-xs">Compare with any saved person<select className={inputCls+" mt-1"} value={target} onChange={e=>setTarget(e.target.value)}><option value="">Recommended connections</option>{people.filter(p=>p.id!==person.id).sort((a,b)=>a.name.localeCompare(b.name)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    {comparison ? <PairDetails pair={comparison}/> : pairs.slice(0,limit).map(p=><details key={p.b.id} className="rounded border border-line p-3"><summary className="cursor-pointer text-sm"><strong>{p.b.name}</strong><span className="mt-1 block text-xs text-fg-muted">{[p.recorded.length? "Recorded link": "",p.documented.length?"Published collaboration reference":"",p.shared.length? p.shared.length+" shared capabilities":"",p.opportunities.length?p.opportunities.length+" potential collaborations":""].filter(Boolean).join(" · ")}</span></summary><div className="mt-3"><PairDetails pair={p}/></div></details>)}
    {!comparison && pairs.length>limit && <button className="text-xs text-amber underline" onClick={()=>setLimit(n=>n+8)}>Show more connections ({pairs.length-limit})</button>}
  </section>;
}

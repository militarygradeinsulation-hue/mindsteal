import { useEffect,useMemo,useState } from "react";
import { ArrowRight, Brain, MessageCircle, Trash2 } from "lucide-react";
import { EvidenceBrain,type VisualNode,type VisualEdge } from "./evidence-brain";
import { PATTERNS,recordPatternEntries,selfPatternEntries,summarizePatterns,patternPoint,type PatternId,type PatternEntry } from "@/lib/mindprint/reasoning-patterns";
import type { SceneRecord } from "@/lib/mindprint/intelligence-view";
import type { TrailNote } from "@/lib/mindprint/trail-notes";
import "./pattern-reflection-panel.css";
type Props={profileId:string;initialScope?:"records"|"self";records:SceneRecord[];notes?:TrailNote[];onOpenRecord:(id:string)=>void;onDiscuss:(prompt:string)=>void;onSelfConversation?:(prompt?:string)=>void;onRemoveReflection?:(id:string)=>void};
const short=(s:string,n=90)=>s.length>n?s.slice(0,n-1)+"…":s;
export function PatternReflectionPanel({profileId,records,notes,onOpenRecord,onDiscuss,onSelfConversation,onRemoveReflection,initialScope="records"}:Props){
  const [scope,setScope]=useState<"records"|"self">(initialScope);
  const [active,setActive]=useState<PatternId|"all">("all");
  const [entryId,setEntryId]=useState<string|null>(null);
  const [confirm,setConfirm]=useState<string|null>(null);
  const saved=useMemo(()=>recordPatternEntries(records),[records]);
  const self=useMemo(()=>selfPatternEntries(notes,profileId),[notes,profileId]);
  const entries=scope==="self"?self:saved;
  const groups=useMemo(()=>summarizePatterns(entries),[entries]);
  const selected=entries.find(e=>e.id===entryId);
  const list=active==="all"?entries:groups.find(g=>g.id===active)?.entries??[];
  const visible=useMemo(()=>[...list].sort((a,b)=>Number(b.id===entryId)-Number(a.id===entryId)).slice(0,48),[list,entryId]);
  const graph=useMemo(()=>{
    const nodes:VisualNode[]=groups.filter(g=>g.entries.length>0).map(g=>({id:"zone:"+g.id,title:g.label,category:g.entries.length+" matching records",color:g.color,weight:g.entries.length,point:{x:g.x,y:g.y,z:g.z}}));
    const edges:VisualEdge[]=[];
    for(const e of visible){
      const p=PATTERNS.find(g=>g.id===e.markers[0]?.id);
      if(!p)continue;
      nodes.push({id:e.id,title:short(e.text,45),category:p.label,color:p.color,weight:1,point:patternPoint(e.text,{x:p.x,y:p.y,z:p.z},e.id)});
      for(const m of e.markers)edges.push({a:"zone:"+m.id,b:e.id,kind:"Literal language marker"});
    }
    return {nodes,edges};
  },[groups,visible]);
  useEffect(()=>{if(entryId&&!entries.some(e=>e.id===entryId))setEntryId(null)},[entries,entryId]);
  const choose=(id:string)=>{
    if(id.startsWith("zone:")){setActive(id.slice(5) as PatternId);setEntryId(null);}
    else{setEntryId(id);setConfirm(null);}
  };
  const selectScope=(s:"records"|"self")=>{setScope(s);setActive("all");setEntryId(null);setConfirm(null)};
  const discuss=(entry:PatternEntry|undefined,kind:PatternId|undefined)=>{
    const group=PATTERNS.find(p=>p.id===kind);
    const prompt=entry
      ? (scope==="self"?"Help me reflect on my own statement, not diagnose or assume a trait.":"Analyze only the observable wording of this saved professional passage; do not infer private motives.")+" Statement: "+JSON.stringify(entry.text.slice(0,900))+" "+(group?.question??"What can be checked, and what is still missing?")
      : group?.question??"Help me choose one useful question to check against documented evidence.";
    if(scope==="self")onSelfConversation?.(prompt);else onDiscuss(prompt);
  };
  const next=groups.find(g=>g.id==="evidence"&&!g.entries.length)??groups.find(g=>g.id==="outcomes"&&!g.entries.length)??groups.find(g=>g.id==="alternatives"&&!g.entries.length)??groups.find(g=>g.entries.length>0)??groups[0];
  return <section className="mp-patterns" aria-label="Evidence patterns and self-reflection">
    <header><div><span className="mp-iv-kicker">OBSERVED LANGUAGE / VERIFICATION LOOP</span><h2><Brain size={19}/> Patterns &amp; reflection</h2><p>Explore wording that is actually present in the records. These are language markers, not personality scores, brain activity or a diagnosis.</p></div></header>
    <div className="mp-pattern-scope" role="group" aria-label="Pattern evidence scope">
      <button type="button" aria-pressed={scope==="records"} onClick={()=>selectScope("records")}>Saved professional passages ({saved.length})</button>
      <button type="button" aria-pressed={scope==="self"} onClick={()=>selectScope("self")}>My conversation statements ({self.length})</button>
      {onSelfConversation&&<button type="button" onClick={()=>onSelfConversation()}><MessageCircle size={14}/> Start my reflection conversation</button>}
    </div>
    <p className="mp-pattern-note">{scope==="self"?"Only statements explicitly saved by you on this profile appear here. Conversation dates are recording dates, not dates of life events. AI replies are excluded.":"Counts refer to distinct matching saved passages, not a person's true cognitive abilities or frequencies across their life. A passage can match several categories."}</p>
    <div className="mp-pattern-groups">
      <button type="button" aria-pressed={active==="all"} onClick={()=>{setActive("all");setEntryId(null)}}><strong>{entries.length}</strong><span>All statements</span></button>
      {groups.map(g=><button type="button" key={g.id} aria-pressed={active===g.id} style={{"--pattern":g.color} as React.CSSProperties} onClick={()=>{setActive(g.id);setEntryId(null)}}><strong>{g.entries.length}</strong><span>{g.label}</span></button>)}
    </div>
    {!!graph.nodes.length&&<div className="mp-pattern-brain"><EvidenceBrain nodes={graph.nodes} edges={graph.edges} selectedId={entryId??(active==="all"?undefined:"zone:"+active)} onSelect={choose}/></div>}
    <div className="mp-pattern-next"><span className="mp-iv-kicker">NEXT VERIFICATION STEP</span><strong>{next.question}</strong><p>{next.entries.length?"Use the exact statements to check the claim and record the outcome.":"No matching marker was found in this collection. That does not establish a missing skill; ask or collect a supporting example."}</p><button type="button" disabled={scope==="self"&&!onSelfConversation} onClick={()=>discuss(selected,next.id)}>Discuss next check <ArrowRight size={14}/></button></div>
    <div className="mp-pattern-list"><h3>{active==="all"?"Evidence statements":groups.find(g=>g.id===active)?.label} ({list.length})</h3>
      {!list.length&&<p>{scope==="self"?"Start a reflection conversation and explicitly enable saving your typed statements.":"No passage in this collection matches this language category. Add or review source material."}</p>}
      {list.map(e=><article key={e.id} className={entryId===e.id?"is-selected":""}><button type="button" className="mp-pattern-entry" aria-expanded={entryId===e.id} onClick={()=>{setEntryId(entryId===e.id?null:e.id);setConfirm(null)}}><span><strong>{short(e.text,105)}</strong><small>{e.source} · {e.dateLabel??"Date not established"}</small></span><ArrowRight size={14}/></button><div className="mp-pattern-markers">{e.markers.map(m=><span key={m.id} style={{"--pattern":PATTERNS.find(g=>g.id===m.id)?.color} as React.CSSProperties}>{PATTERNS.find(g=>g.id===m.id)?.label}: “{m.marker}”</span>)}{!e.markers.length&&<small>No matching language marker</small>}</div>{entryId===e.id&&<div className="mp-pattern-full"><p>{e.text}</p><div>{e.recordId&&<button type="button" onClick={()=>onOpenRecord(e.recordId!)}>Inspect full source <ArrowRight size={13}/></button>}<button type="button" disabled={scope==="self"&&!onSelfConversation} onClick={()=>discuss(e,e.markers[0]?.id)}>Discuss statement</button>{e.noteId&&onRemoveReflection&&(confirm===e.noteId?<button type="button" onClick={()=>{onRemoveReflection(e.noteId!);setEntryId(null);setConfirm(null)}}>Confirm remove statement</button>:<button type="button" onClick={()=>setConfirm(e.noteId!)}><Trash2 size={13}/> Remove statement</button>)}</div></div>}</article>)}
    </div>
  </section>;
}

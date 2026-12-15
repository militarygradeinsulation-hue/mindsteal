import {lazy,Suspense,useMemo,useState} from "react";
import {Brain,ExternalLink,Pause,Play,RotateCcw} from "lucide-react";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {buildWebsiteBrainGraph} from "@/lib/mindprint/website-brain-graph";
import type {WebsiteBrainRecord} from "@/lib/mindprint/website-brain-graph";

const EvidenceBrain=lazy(()=>import("./evidence-brain").then(module=>({default:module.EvidenceBrain})));
const WebsiteAnatomicalBrain=lazy(()=>import("./website-anatomical-brain").then(module=>({default:module.WebsiteAnatomicalBrain})));
const control="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/20 bg-[#0b111a] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10";

function RecordInspector({record,related,onSelect}:{record:WebsiteBrainRecord;related:WebsiteBrainRecord[];onSelect:(id:string)=>void}){
  return <aside className="min-w-0 border-y border-[#315465] bg-[#0b1a24] p-4 text-sm leading-relaxed text-[#e0eff5]" aria-label="Selected brain evidence" aria-live="polite">
    <p className="font-mono text-[11px] uppercase tracking-wider text-[#e0ad85]">{record.category}</p>
    <h4 className="mt-1 break-words text-base font-semibold text-white">{record.title}</h4>
    <p className="mt-2 whitespace-pre-wrap break-words">{record.text}</p>
    {record.date&&<p className="mt-2 text-xs text-[#a9c8db]">{record.kind==="source"?"Source capture date":"Recorded date or period"}: {record.date}</p>}
    {record.basis&&<p className="mt-1 break-words text-xs text-[#a9c8db]">{record.basis.replaceAll("_"," ")}</p>}
    {record.next&&<p className="mt-3 rounded-md border border-[#b98562]/35 p-3 text-sm"><strong className="text-[#f0bb95]">Next question:</strong> {record.next}</p>}
    {record.sources.length>0&&<div className="mt-3 space-y-1"><p className="text-xs font-semibold text-[#a9c8db]">Supporting sources</p>{record.sources.map(s=><div key={s.ref} className="break-words text-sm">{s.url?<a href={s.url} target="_blank" rel="noopener noreferrer" className="text-[#f0bb95] underline underline-offset-2">{s.ref} · {s.name}<ExternalLink size={12} className="ml-1 inline"/></a>:<span>{s.ref} · {s.name}</span>}</div>)}</div>}
    {related.length>0&&<section className="mt-3 rounded-md border border-[#315465] p-3"><h5 className="font-semibold text-[#bfe9f5]">Connected records ({related.length})</h5><div className="mt-2 grid gap-2 sm:grid-cols-2">{related.map(r=><button key={r.id} type="button" onClick={()=>onSelect(r.id)} className="min-w-0 rounded-md border border-[#315465] bg-[#08131b] p-3 text-left text-xs leading-relaxed text-[#e0eff5] hover:border-[#f0bb95]"><span className="block text-[#f0bb95]">{r.category}</span><span className="mt-1 block break-words">{r.kind==="evidence"?r.text:r.title}</span></button>)}</div></section>}
  </aside>;
}

export function WebsiteIntelligenceBrain({report}:{report:BrainCodeReport}){
  const graph=useMemo(()=>buildWebsiteBrainGraph(report),[report]);
  const [selection,setSelection]=useState<string|undefined>();
  const [rotate,setRotate]=useState(false);
  const [reset,setReset]=useState(0);
  const [expanded,setExpanded]=useState(true);
  const [renderer,setRenderer]=useState<"anatomical"|"evidence">("anatomical");
  const [graphicsFallback,setGraphicsFallback]=useState(false);
  const fallback=()=>{setRenderer("evidence");setRotate(false);setGraphicsFallback(true);};
  const selectedId=selection&&graph.records.has(selection)?selection:graph.defaultId;
  const selected=selectedId?graph.records.get(selectedId):undefined;
  const related=useMemo(()=>graph.edges.flatMap(e=>e.a===selectedId?[graph.records.get(e.b)]:e.b===selectedId?[graph.records.get(e.a)]:[]).filter((r):r is WebsiteBrainRecord=>!!r),[graph,selectedId]);
  function select(id:string){if(graph.records.has(id)){setSelection(id);setRotate(false);}}
  return <section aria-label="Interactive intelligence brain" className="min-w-0 rounded-xl border border-[#315465] bg-[#0b111a] p-3 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-60"><p className="font-mono text-[11px] uppercase tracking-widest text-[#e0ad85]">Mindprint · 3D intelligence</p><h3 className="mt-1 text-xl font-semibold"><Brain className="mr-2 inline text-[#e0ad85]" size={22}/>Explore the brain</h3><p className="mt-2 text-sm leading-relaxed text-white/75">Rotate, zoom and select a record to inspect the actual statements and sources behind this person's documented reasoning.</p></div>
      {graph.nodes.length>0&&<div className="flex flex-wrap gap-2">
        <button type="button" className={control} aria-expanded={expanded} onClick={()=>{setExpanded(v=>!v);setRotate(false)}}>{expanded?"Hide brain":"Show brain"}</button>
        {expanded&&<><button type="button" className={control} aria-pressed={rotate} onClick={()=>setRotate(v=>!v)}>{rotate?<Pause size={15}/>:<Play size={15}/>} {rotate?"Pause rotation":"Rotate"}</button><button type="button" className={control} onClick={()=>{setRotate(false);setReset(v=>v+1);setSelection(undefined)}}><RotateCcw size={15}/> Reset</button></>}
      </div>}
    </div>
    {graph.nodes.length===0?<p className="mt-4 rounded-md border border-white/10 p-4 text-sm text-white/70">No source-linked records are available to visualize yet.</p>:<>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/65"><span>{graph.nodes.length} records</span><span>{graph.edges.length} source-backed connections</span><span>No additional research calls</span></div>
      {expanded&&<div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Brain visualization mode">
        <button type="button" className={control+(renderer==="anatomical"?" !border-[#e0ad85] !text-[#f0bb95]":"")} aria-pressed={renderer==="anatomical"} onClick={()=>{setRenderer("anatomical");setRotate(false);setGraphicsFallback(false)}}>Anatomical brain</button>
        <button type="button" className={control+(renderer==="evidence"?" !border-[#e0ad85] !text-[#f0bb95]":"")} aria-pressed={renderer==="evidence"} onClick={()=>{setRenderer("evidence");setRotate(false)}}>Evidence map</button>
        {graphicsFallback&&<span role="status" className="text-xs text-white/75">Anatomical graphics unavailable on this device. The evidence map retains the same records.</span>}
      </div>}
      {expanded&&<div className="mp-website-brain mt-3 min-w-0 overflow-hidden rounded-lg border border-[#315465]">
        <Suspense fallback={<div role="status" className="grid min-h-72 place-items-center p-4 text-sm text-white/75">Loading interactive brain…</div>}>
          {renderer==="anatomical"?<WebsiteAnatomicalBrain report={report} graph={graph} selectedId={selectedId} onSelect={select} rotate={rotate} reset={reset} onFallback={fallback} detail={selected?<RecordInspector record={selected} related={related} onSelect={select}/>:undefined}/>:<EvidenceBrain nodes={graph.nodes} edges={graph.edges} selectedId={selectedId} onSelect={select} rotate={rotate} onStop={()=>setRotate(false)} reset={reset} detail={selected?<RecordInspector record={selected} related={related} onSelect={select}/>:undefined}/> }
        </Suspense>
      </div>}
    </>}
    <p className="mt-3 text-xs leading-relaxed text-white/65">Both renderers use the same authorized evidence. The anatomical wireframe is illustrative; its positions and colors do not represent measured brain activity. Connections between selectable records represent cited sources or supporting statements, not inferred personal relationships.</p>
  </section>;
}

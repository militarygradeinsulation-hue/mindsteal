import {useEffect,useMemo,useRef,useState} from "react";
import {Brain,Pause,Play,ExternalLink} from "lucide-react";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {websiteEvidenceBrain} from "@/lib/mindprint/website-evidence-brain";
import {EvidenceBrain} from "./evidence-brain";
import "./website-evidence-brain.css";

export function WebsiteEvidenceBrain({report}:{report:BrainCodeReport}){
  const graph=useMemo(()=>websiteEvidenceBrain(report),[report]);
  const [selected,setSelected]=useState<string|undefined>(graph.initialId);
  const [spinning,setSpinning]=useState(false);
  const [visible,setVisible]=useState(true);
  const region=useRef<HTMLElement>(null);
  useEffect(()=>{
    const el=region.current;
    if(!el||typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{threshold:.05});
    observer.observe(el);
    return()=>observer.disconnect();
  },[]);
  const selectedId=selected&&graph.records.has(selected)?selected:graph.initialId;
  const record=selectedId?graph.records.get(selectedId):undefined;
  const links=useMemo(()=>graph.edges.flatMap(e=>{
    const other=e.a===selectedId?e.b:e.b===selectedId?e.a:undefined;
    const related=other?graph.records.get(other):undefined;
    return related?[{record:related,kind:e.kind}]:[];
  }),[graph,selectedId]);
  const inspect=(id:string)=>{setSpinning(false);setSelected(id);};
  return <section ref={region} id="brain-visual" className="mp-web-brain scroll-mt-24" aria-labelledby="web-brain-title">
    <header className="mp-web-brain-head">
      <div><p className="mp-web-brain-kicker"><Brain size={17}/> Interactive intelligence</p>
      <h3 id="web-brain-title">Explore the evidence brain</h3>
      <p>Rotate, pan and zoom the same 3D environment used inside Mindprint. Select a numbered marker to illuminate its information zones and read the supporting records.</p></div>
      {graph.nodes.length>0&&<button type="button" className="mp-web-brain-toggle" aria-pressed={spinning} onClick={()=>setSpinning(v=>!v)}>{spinning?<Pause size={15}/>:<Play size={15}/>} {spinning?"Stop rotation":"Auto rotate"}</button>}
    </header>
    {graph.nodes.length>0?<div className="mp-web-brain-workbench">
      <div className="mp-web-brain-scene">
        <EvidenceBrain nodes={graph.nodes} edges={graph.edges} selectedId={selectedId} onSelect={inspect} rotate={spinning&&visible} onStop={()=>setSpinning(false)}/>
      </div>
      <aside className="mp-web-brain-inspector" aria-label="Selected brain record" aria-live="polite">
        <p className="mp-web-brain-kicker">Evidence inspector</p>
        {record?<><p className="mp-web-brain-category">{record.category}</p><h4>{record.title}</h4><p className="mp-web-brain-detail">{record.detail}</p>
          {record.source&&<p className="mp-web-brain-meta">Source {record.source}{record.basis?" · "+record.basis.replaceAll("_"," "):""}</p>}
          {record.date&&<p className="mp-web-brain-meta">{record.id.startsWith("event:")?"Recorded event date or period":"Source capture date"}: {record.date}</p>}
          {record.url&&<a href={record.url} target="_blank" rel="noopener noreferrer">Open original source <ExternalLink size={12}/></a>}
          {record.next&&<div className="mp-web-brain-next"><b>Next verification question</b><p>{record.next}</p></div>}
          <div className="mp-web-brain-links">
            <h5>Connected records ({links.length})</h5>
            {links.length?links.map(({record:r,kind})=><button type="button" key={r.id} onClick={()=>inspect(r.id)}><small>{kind}</small><span>{r.title}</span>{r.source&&<small>Source {r.source}</small>}</button>):<p>No direct record links in the approved material.</p>}
          </div>
        </>:<p>Select a record to inspect the evidence.</p>}
      </aside>
    </div>:<p className="mp-web-brain-empty">No approved records are available to plot. Mindprint does not invent evidence markers.</p>}
    <p className="mp-web-brain-note">This is a visualization of documented professional statements and their cited sources, not measured neurological activity. Connections represent supporting statements or exact source references.</p>
  </section>;
}

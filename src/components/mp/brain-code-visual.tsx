import {useMemo,useState} from "react";
import {Brain,ExternalLink,Play,Pause} from "lucide-react";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {buildBrainCodeScene} from "@/lib/mindprint/brain-code-scene";
import {EvidenceBrain} from "./evidence-brain";
import "./brain-code-report.css";

export function BrainCodeVisual({report}:{report:BrainCodeReport}){
  const scene=useMemo(()=>buildBrainCodeScene(report),[report]);
  const [selection,setSelection]=useState<string|undefined>(()=>scene.nodes.find(n=>n.id.startsWith("term:"))?.id??scene.nodes.find(n=>n.id.startsWith("passage:"))?.id??scene.nodes[0]?.id);
  const [rotate,setRotate]=useState(false);
  const record=selection?scene.records.get(selection):undefined;
  const source=(ref:string)=>{
    const s=report.sources.find(s=>s.ref===ref);
    return s?.url?<a className="mp-bc-source" href={s.url} target="_blank" rel="noopener noreferrer">{ref} · {s.name}<ExternalLink size={12}/></a>:<span>{ref}{s?.name?" · "+s.name:""}</span>;
  };
  return <section className="mp-bc-visual" aria-label="Interactive Brain Code intelligence map">
    <div className="mp-bc-visual-head">
      <div><p className="mp-bc-kicker"><Brain size={17}/> LIVE INTELLIGENCE MAP</p><h2>Explore {report.identity.name}'s documented reasoning</h2><p>Select a numbered node to illuminate its information zones, see the supporting statements, and follow its actual source connections.</p></div>
      <button type="button" aria-pressed={rotate} onClick={()=>setRotate(v=>!v)}>{rotate?<Pause size={15}/>:<Play size={15}/>} {rotate?"Pause orbit":"Auto orbit"}</button>
    </div>
    {scene.nodes.length>0?<EvidenceBrain nodes={scene.nodes} edges={scene.edges} selectedId={record?.id} onSelect={id=>{setRotate(false);setSelection(id)}} rotate={rotate} onStop={()=>setRotate(false)}
      recordInspector={<aside className="mp-bc-inspector" aria-label="Selected brain record" aria-live="polite">
        <p className="mp-bc-kicker">SELECTED RECORD</p>
        {record?<><p className="mp-bc-category">{record.category}{record.date?" · "+record.date:""}</p><h3>{record.title}</h3>
          <p className="mp-bc-record-text">{record.text}</p>
          {record.terms?.length? <div className="mp-bc-term-tags">{record.terms.map(t=><span key={t}>{t}</span>)}</div>:null}
          {record.passages?.length?<div className="mp-bc-inspector-proofs"><h4>Supporting statements</h4>{record.passages.map((p,i)=><blockquote key={i}><p>{p.text}</p><small>{source(p.source)}</small></blockquote>)}</div>:null}
          <div className="mp-bc-inspector-sources"><h4>Source references</h4>{record.sources.map(ref=><div key={ref}>{source(ref)}</div>)}</div>
          {record.next&&<p className="mp-bc-next"><b>Next verification question</b><br/>{record.next}</p>}
        </>:<p>Select a brain marker or a record in the directory.</p>}
      </aside>}
    />:<div className="mp-bc-empty">There are no approved source-backed records to map yet. Add or approve professional evidence to populate this brain.</div>}
    <p className="mp-bc-note">The same spatial evidence viewer used in Mindprint. Illuminated areas represent categories of documented information, not observed neurological activity or private thoughts. Connections show only saved source and supporting-statement relationships.</p>
  </section>;
}

import {useEffect,useMemo,useRef,useState} from "react";
import {buildConstellation,mountConstellation,type ConstellationHandle,type ConstellationNode,type ConstellationEdge} from "./constellation-field.js";
import "./constellation-field.css";

type Props={nodes:ConstellationNode[];edges:ConstellationEdge[];selectedId?:string;onSelect:(id:string)=>void;onFocusBranch?:(id:string)=>void};
export function EvidenceConstellation({nodes,edges,selectedId,onSelect,onFocusBranch}:Props){
  const canvas=useRef<HTMLCanvasElement>(null),handle=useRef<ConstellationHandle|null>(null);
  const selectRef=useRef(onSelect);selectRef.current=onSelect;
  const [running,setRunning]=useState(false);
  useEffect(()=>{setRunning(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)},[]);
  const graph=useMemo(()=>buildConstellation(nodes,edges),[nodes,edges]);
  useEffect(()=>{
    if(!canvas.current)return;
    handle.current=mountConstellation(canvas.current,graph,{running:false,onSelect:id=>selectRef.current(id)});
    return()=>{handle.current?.destroy();handle.current=null};
  },[graph]);
  useEffect(()=>{handle.current?.setSelected(selectedId)},[selectedId,graph]);
  useEffect(()=>{handle.current?.setRunning(running)},[running,graph]);
  const selected=graph.nodeMap.get(selectedId??"")?.n;
  const typeCounts=useMemo(()=>{const counts=new Map<string,number>();for(const e of graph.links)counts.set(e.kind,(counts.get(e.kind)??0)+1);return [...counts].sort((a,b)=>b[1]-a[1])},[graph]);
  const matching=selected?graph.links.filter(e=>e.a.n.id===selected.id||e.b.n.id===selected.id):[];
  return <section className="mp-constellation" aria-label="Evidence constellation">
    <div className="mp-cf-top"><div><strong>EVIDENCE / CONSTELLATION</strong><br/><small>Source-linked spatial view</small></div>
      <div className="mp-cf-controls"><button type="button" aria-pressed={running} onClick={()=>setRunning(r=>!r)}>{running?"Pause motion":"Resume motion"}</button><button type="button" aria-label="Zoom constellation out" onClick={()=>handle.current?.zoom(.85)}>−</button><button type="button" aria-label="Zoom constellation in" onClick={()=>handle.current?.zoom(1.18)}>+</button><button type="button" onClick={()=>handle.current?.reset()}>Reset</button>{onFocusBranch&&selectedId&&<button type="button" onClick={()=>onFocusBranch(selectedId)}>Open full event</button>}</div>
    </div>
    <div className="mp-cf-stage"><canvas ref={canvas} tabIndex={0} aria-label="Three dimensional evidence field. Drag or use arrow keys to orbit. Use plus or minus to zoom. Choose a record in the directory to inspect it."/>
      <div className="mp-cf-coordinates"><b>FIELD ACTIVE</b><br/>{graph.clusters.length} CATEGORY GROUPS / {graph.total} RECORDS<br/>{graph.links.length} SOURCE LINKS</div>
      <div className="mp-cf-key"><span><b>◇</b> evidence anchor · filaments illustrative</span><span>Drag to orbit · wheel to zoom</span></div>
    </div>
    <div className="mp-cf-deck">
      <div className="mp-cf-panel"><h4>SOURCE DISTRIBUTION</h4>{graph.clusters.map(c=><div key={c.name}><div className="mp-cf-line"><span>{c.name}</span><strong>{c.items.length}</strong></div><div className="mp-cf-meter"><i style={{width:(100*c.items.length/Math.max(1,graph.total))+"%",background:c.color}}/></div></div>)}</div>
      <div className="mp-cf-panel"><h4>LINK REGISTER</h4><div className="mp-cf-count">{graph.links.length}</div><p>Existing graph links</p>{typeCounts.slice(0,5).map(([kind,n])=><div className="mp-cf-line" key={kind}><span>{kind}</span><strong>{n}</strong></div>)}<div className="mp-cf-line"><span>Cross-category bundles</span><strong>{graph.bridges.length}</strong></div></div>
      <div className="mp-cf-panel"><h4>RECORD INDEX</h4><div className="mp-cf-matrix" aria-hidden="true">{Array.from({length:72},(_,i)=><i key={i} className={i<Math.min(72,graph.total)?"active":""}/>)}</div><div className="mp-cf-line"><span>Evidence records</span><strong>{graph.total}</strong></div><div className="mp-cf-line"><span>Illustrative vertices</span><strong>{graph.vertices.toLocaleString()}</strong></div></div>
      <div className="mp-cf-panel"><h4>RECORD INSPECTOR</h4>{selected?<><div className="mp-cf-line"><span>{selected.category}</span><strong>{matching.length} links</strong></div><p style={{color:"#e7d5e7"}}>{selected.title}</p>{matching.slice(0,4).map((e,i)=><div className="mp-cf-line" key={i}><span>{e.a.n.id===selected.id?e.b.n.title:e.a.n.title}</span><strong>{e.kind}</strong></div>)}</>:<p>Select an anchor or use the existing record directory.</p>}</div>
    </div>
    <div className="mp-cf-foot">Category clusters, particle motion and filament density are illustrative. Link bundles reflect existing graph relationships; they do not represent new evidence or live research activity. At most 160 record anchors are drawn at once; the record directory retains all records.</div>
  </section>
}

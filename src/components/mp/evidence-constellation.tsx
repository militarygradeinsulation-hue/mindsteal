import {useEffect,useMemo,useRef,useState} from "react";
import {zone as zoneInfo} from "@/lib/mindprint/brain-zones";
import {buildConstellation,mountConstellation,type ConstellationHandle,type ConstellationNode,type ConstellationEdge,type ConstellationTelemetry} from "./constellation-field.js";
import "./constellation-field.css";

type Props={nodes:ConstellationNode[];edges:ConstellationEdge[];selectedId?:string;onSelect:(id:string)=>void;onFocusBranch?:(id:string)=>void};
type Inspection={kind:"overview"}|{kind:"group";name:string}|{kind:"record";id:string};
type Mode="thinking"|"sources";
const theme=(n:ConstellationNode)=>n.zones?.length?zoneInfo(n.zones[0].id).label:"Unclassified evidence";
export function EvidenceConstellation({nodes,edges,selectedId,onSelect,onFocusBranch}:Props){
  const canvas=useRef<HTMLCanvasElement>(null),handle=useRef<ConstellationHandle|null>(null);
  const selectRef=useRef(onSelect);selectRef.current=onSelect;
  const [running,setRunning]=useState(false);
  const [intensity,setIntensity]=useState(1.5);
  const [mode,setMode]=useState<Mode>("thinking");
  const [view,setView]=useState<Inspection>(()=>selectedId?{kind:"record",id:selectedId}:{kind:"overview"});
  const [telemetry,setTelemetry]=useState<ConstellationTelemetry>({signals:0,zoom:1,fps:0});
  const [filter,setFilter]=useState("");
  useEffect(()=>{setRunning(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)},[]);
  const grouping=useMemo(()=>nodes.map(n=>({...n,group:mode==="thinking"?theme(n):undefined})),[nodes,mode]);
  const graph=useMemo(()=>buildConstellation(grouping,edges),[grouping,edges]);
  function inspectRecord(id:string){setView({kind:"record",id});setFilter("");selectRef.current(id)}
  function inspectGroup(name:string){setView({kind:"group",name});setFilter("")}
  function overview(){setView({kind:"overview"});setFilter("");handle.current?.reset()}
  useEffect(()=>{
    if(!canvas.current)return;
    const engine=mountConstellation(canvas.current,graph,{running:false,onSelect:id=>{setView({kind:"record",id});setFilter("");selectRef.current(id)},onGroupSelect:name=>{setView({kind:"group",name});setFilter("")},onTelemetry:setTelemetry});
    handle.current=engine;
    return()=>{engine.destroy();if(handle.current===engine)handle.current=null};
  },[graph]);
  const priorSelected=useRef(selectedId);
  useEffect(()=>{
    if(priorSelected.current===selectedId)return;
    priorSelected.current=selectedId;
    setView(selectedId?{kind:"record",id:selectedId}:{kind:"overview"});
    setFilter("");
  },[selectedId]);
  useEffect(()=>{
    if(view.kind==="record"&&graph.nodeMap.has(view.id)){handle.current?.focusRecord(view.id)}
    else if(view.kind==="group"&&graph.clusters.some(c=>c.name===view.name)){handle.current?.focusGroup(view.name)}
    else{handle.current?.reset();if(view.kind!=="overview")setView({kind:"overview"})}
  },[view,graph]);
  useEffect(()=>{handle.current?.setRunning(running)},[running,graph]);
  useEffect(()=>{handle.current?.setIntensity(intensity)},[intensity,graph]);
  const selection=view.kind==="record"?graph.nodeMap.get(view.id):undefined;
  const selected=selection?.n;
  const group=view.kind==="group"?graph.clusters.find(c=>c.name===view.name):selection?graph.clusters[selection.cluster]:undefined;
  const typeCounts=useMemo(()=>{const counts=new Map<string,number>();for(const e of graph.links)counts.set(e.kind,(counts.get(e.kind)??0)+1);return [...counts].sort((a,b)=>b[1]-a[1])},[graph]);
  const matching=selected?graph.links.filter(e=>e.a.n.id===selected.id||e.b.n.id===selected.id):[];
  const records=group?.items.filter(n=>(n.title+" "+n.category).toLowerCase().includes(filter.trim().toLowerCase()))??[];
  return <section className="mp-constellation" aria-label="Evidence constellation and thinking themes">
    <div className="mp-cf-top">
      <div><strong>EVIDENCE / MIND FIELD</strong><br/><small>Evidence-backed themes · simulated electrical motion</small></div>
      <div className="mp-cf-controls">
        <button type="button" aria-pressed={mode==="thinking"} onClick={()=>{setMode("thinking");overview()}}>Thinking themes</button>
        <button type="button" aria-pressed={mode==="sources"} onClick={()=>{setMode("sources");overview()}}>Evidence sources</button>
        <button type="button" aria-pressed={running} onClick={()=>setRunning(r=>!r)}>{running?"Pause motion":"Resume motion"}</button>
        <button type="button" aria-label="Zoom constellation out" onClick={()=>handle.current?.zoom(.8)}>−</button>
        <button type="button" aria-label="Zoom constellation in" onClick={()=>handle.current?.zoom(1.25)}>+</button>
        <button type="button" onClick={overview}>Overview</button>
        <label className="mp-cf-intensity">Signal intensity <input aria-label="Visual signal intensity" type="range" min=".5" max="2.5" step=".25" value={intensity} onChange={e=>setIntensity(Number(e.target.value))}/></label>
      </div>
    </div>
    <div className="mp-cf-stage">
      <canvas ref={canvas} tabIndex={0} aria-label="Interactive 3D evidence field. Select a cluster to zoom in, then select a record diamond. Drag or use arrow keys to orbit. Wheel, pinch or use plus and minus to zoom. Cluster and record lists provide keyboard alternatives."/>
      <div className="mp-cf-coordinates"><b>{running?"SIGNAL ANIMATION ACTIVE":"SIGNAL ANIMATION PAUSED"}</b><br/>{graph.clusters.length} {mode==="thinking"?"THEMES":"CATEGORIES"} / {graph.total} RECORDS<br/>{graph.links.length} GRAPH LINKS / {telemetry.zoom.toFixed(1)}× ZOOM<br/>{running?telemetry.signals:0} DISPLAY PULSES · NOT MEASURED ACTIVITY</div>
      {group&&<div className="mp-cf-focus-card"><small>{selected?"RECORD SELECTED":"THEME FOCUSED"}</small><strong>{selected?.title??group.name}</strong><span>{selected?selected.category:group.items.length+" evidence records"}</span>{selected?.zones?.[0]&&<span>{zoneInfo(selected.zones[0].id).label} · {selected.zones[0].why}</span>}</div>}
      <div className="mp-cf-key"><span><b>◇</b> actual evidence anchor · electric filaments illustrative</span><span>Click cluster to inspect · drag to orbit · pinch / wheel to zoom</span></div>
    </div>
    <div className="mp-cf-deck">
      <div className="mp-cf-panel"><h4>{mode==="thinking"?"THINKING THEMES":"SOURCE DISTRIBUTION"}</h4>{graph.clusters.map(c=><button type="button" key={c.name} className="mp-cf-theme" aria-pressed={group?.name===c.name} onClick={()=>inspectGroup(c.name)}><span className="mp-cf-line"><span>{c.name}</span><strong>{c.items.length}</strong></span><span className="mp-cf-meter"><i style={{width:(100*c.items.length/Math.max(1,graph.total))+"%",background:c.color}}/></span></button>)}</div>
      <div className="mp-cf-panel"><h4>RELATIONSHIP REGISTER</h4><div className="mp-cf-count">{graph.links.length}</div><p>Existing graph links</p>{typeCounts.slice(0,5).map(([kind,n])=><div className="mp-cf-line" key={kind}><span>{kind}</span><strong>{n}</strong></div>)}<div className="mp-cf-line"><span>Cross-theme bundles</span><strong>{graph.bridges.length}</strong></div></div>
      <div className="mp-cf-panel"><h4>FIELD TELEMETRY</h4><div className="mp-cf-count">{running?telemetry.signals:0}</div><p>Simulated pulses drawn per sampled frame</p><div className="mp-cf-line"><span>Evidence records</span><strong>{graph.total}</strong></div><div className="mp-cf-line"><span>Decorative vertices</span><strong>{graph.vertices.toLocaleString()}</strong></div><div className="mp-cf-line"><span>Zoom</span><strong>{telemetry.zoom.toFixed(1)}×</strong></div><div className="mp-cf-line"><span>Sampled rendering rate</span><strong>{running?telemetry.fps+" FPS":"Paused"}</strong></div></div>
      <div className="mp-cf-panel mp-cf-inspector">
        <h4>{selected?"EVIDENCE INSPECTOR":group?"THEME / RECORDS":"INSPECTOR"}</h4>
        {selected?<>
          <strong className="mp-cf-record-title">{selected.title}</strong>
          <p>{selected.category} · {matching.length} existing links</p>
          <div className="mp-cf-inspector-actions">{group&&<button type="button" onClick={()=>inspectGroup(group.name)}>Back to theme</button>}{onFocusBranch&&<button type="button" onClick={()=>onFocusBranch(selected.id)}>Open full evidence</button>}</div>
          {selected.zones?.length?<div className="mp-cf-matches"><h5>Matched theme signals</h5>{selected.zones.map(h=>{const z=zoneInfo(h.id);return <div className="mp-cf-match" key={h.id}><strong style={{color:z.color}}>{z.label}</strong><span>Matched: {h.why}</span><small>{z.question}</small></div>})}</div>:<p>No mapped thinking theme for this source record.</p>}
          {matching.length>0&&<div className="mp-cf-record-list"><h5>Connected evidence</h5>{matching.map((e,i)=>{const other=e.a.n.id===selected.id?e.b.n:e.a.n;return <button type="button" key={other.id+"-"+e.kind+"-"+i} onClick={()=>inspectRecord(other.id)}><span>{other.title}</span><small>{e.kind}</small></button>})}</div>}
        </>:group?<>
          <strong className="mp-cf-record-title">{group.name}</strong><p>{group.items.length} records grouped by {mode==="thinking"?"primary matched theme":"source category"}.</p>
          <label className="mp-cf-search">Find record <input type="search" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search evidence"/></label>
          <div className="mp-cf-record-list">{records.map(n=><button type="button" key={n.id} onClick={()=>inspectRecord(n.id)}><span>{n.title}</span><small>{n.category}</small></button>)}{records.length===0&&<p>No matching records.</p>}</div>
        </>:<p>Choose a thinking theme or category in the graph or list, then select an evidence record to read why it was mapped and explore its connections.</p>}
      </div>
    </div>
    <div className="mp-cf-foot">Thinking themes use the existing rule-based evidence matches, not observations of a person’s internal thoughts. Electrical animation, particle density and pulse counts are illustrative interface activity, not measured brain activity. Up to 160 record anchors are shown per focus (plus selected and linked anchors); use the record list for the complete set.</div>
  </section>
}

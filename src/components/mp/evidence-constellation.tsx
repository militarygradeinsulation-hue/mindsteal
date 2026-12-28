import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {zone as zoneInfo} from "@/lib/mindprint/brain-zones";
import {buildConstellation,mountConstellation,type ConstellationHandle,type ConstellationNode,type ConstellationEdge,type ConstellationTelemetry} from "./constellation-field.js";
import "./constellation-field.css";
import {EvidenceInstrumentDeck} from "./constellation-instrument-deck";
import {appendAction,type FieldAction,type FieldActionKind} from "./constellation-instrument-model";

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
  const [actions,setActions]=useState<FieldAction[]>([]);
  const actionSeq=useRef(0);
  const logAction=useCallback((kind:FieldActionKind,message:string,recordId?:string)=>{const event={id:++actionSeq.current,kind,message,recordId,at:Date.now()};setActions(e=>appendAction(e,event))},[]);
  useEffect(()=>{setRunning(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)},[]);
  const grouping=useMemo(()=>nodes.map(n=>({...n,group:mode==="thinking"?theme(n):undefined})),[nodes,mode]);
  const graph=useMemo(()=>buildConstellation(grouping,edges),[grouping,edges]);
  const graphRef=useRef(graph);graphRef.current=graph;
  function inspectRecord(id:string){const record=graph.nodeMap.get(id)?.n;if(!record)return;setView({kind:"record",id});setFilter("");logAction("RECORD",record.title,id);selectRef.current(id)}
  function inspectGroup(name:string){if(!graph.clusters.some(c=>c.name===name))return;setView({kind:"group",name});setFilter("");logAction("GROUP",name)}
  function overview(){setView({kind:"overview"});setFilter("");handle.current?.reset();logAction("RESET","Overview")}
  function switchMode(next:Mode){if(next===mode)return;setMode(next);setView({kind:"overview"});setFilter("");logAction("MODE",next==="thinking"?"Thinking themes":"Evidence sources")}
  function sourceGroup(name:string){if(mode!=="sources"){setMode("sources");logAction("MODE","Evidence sources")}setView({kind:"group",name});setFilter("");logAction("GROUP",name)}
  function motion(){const next=!running;setRunning(next);logAction("MOTION",next?"Display resumed":"Display paused")}
  function zoomBy(f:number){if(!handle.current)return;handle.current.zoom(f);logAction("ZOOM",f>1?"Zoom in":"Zoom out")}
  function focusSelection(){if(view.kind==="record")handle.current?.focusRecord(view.id);else if(view.kind==="group")handle.current?.focusGroup(view.name);else return;logAction("ZOOM","Focus selection")}
  useEffect(()=>{logAction("LOAD",graph.total+" records / "+graph.links.length+" graph links")},[graph.total,graph.links.length,logAction]);
  useEffect(()=>{
    if(!canvas.current)return;
    const engine=mountConstellation(canvas.current,graphRef.current,{running:false,onSelect:id=>{const record=graphRef.current.nodeMap.get(id)?.n;if(!record)return;setView({kind:"record",id});setFilter("");logAction("RECORD",record.title,id);selectRef.current(id)},onGroupSelect:name=>{setView({kind:"group",name});setFilter("");logAction("GROUP",name)},onInteraction:kind=>logAction(kind==="orbit"?"ORBIT":"ZOOM",kind==="orbit"?"Camera orbit":kind==="pinch"?"Pinch zoom":kind==="wheel"?"Wheel zoom":"Keyboard zoom"),onTelemetry:setTelemetry});
    handle.current=engine;
    return()=>{engine.destroy();if(handle.current===engine)handle.current=null};
  },[logAction]);
  // A graph or parent selection update must not remount the camera.
  useEffect(()=>{handle.current?.setGraph(graph)},[graph]);
  const priorSelected=useRef(selectedId);
  useEffect(()=>{
    if(priorSelected.current===selectedId)return;
    priorSelected.current=selectedId;
    setView(selectedId?{kind:"record",id:selectedId}:{kind:"overview"});
    setFilter("");
    if(selectedId){const record=graph.nodeMap.get(selectedId)?.n;if(record)logAction("RECORD",record.title,selectedId)}
  },[selectedId,graph,logAction]);
  useEffect(()=>{
    if(view.kind==="record"&&graph.nodeMap.has(view.id)){handle.current?.setSelected(view.id)}
    else if(view.kind==="group"&&graph.clusters.some(c=>c.name===view.name)){handle.current?.setGroup(view.name)}
    else{handle.current?.setSelected();if(view.kind!=="overview")setView({kind:"overview"})}
  },[view,graph]);
  useEffect(()=>{handle.current?.setRunning(running)},[running,graph]);
  useEffect(()=>{handle.current?.setIntensity(intensity)},[intensity,graph]);
  const selection=view.kind==="record"?graph.nodeMap.get(view.id):undefined;
  const selected=selection?.n;
  const group=view.kind==="group"?graph.clusters.find(c=>c.name===view.name):selection?graph.clusters[selection.cluster]:undefined;
  const matching=selected?graph.links.filter(e=>e.a.n.id===selected.id||e.b.n.id===selected.id):[];
  const records=group?.items.filter(n=>(n.title+" "+n.category).toLowerCase().includes(filter.trim().toLowerCase()))??[];
  return <section className="mp-constellation" aria-label="Evidence constellation and thinking themes">
    <div className="mp-cf-top">
      <div><strong>EVIDENCE / MIND FIELD</strong><br/><small>Evidence-backed themes · simulated electrical motion</small></div>
      <div className="mp-cf-controls">
        <button type="button" aria-pressed={mode==="thinking"} onClick={()=>switchMode("thinking")}>Thinking themes</button>
        <button type="button" aria-pressed={mode==="sources"} onClick={()=>switchMode("sources")}>Evidence sources</button>
        <button type="button" aria-pressed={running} onClick={motion}>{running?"Pause motion":"Resume motion"}</button>
        <button type="button" aria-label="Zoom constellation out" onClick={()=>zoomBy(.8)}>−</button>
        <button type="button" aria-label="Zoom constellation in" onClick={()=>zoomBy(1.25)}>+</button>
        <button type="button" onClick={focusSelection} disabled={view.kind==="overview"}>Focus selection</button>
        <button type="button" onClick={overview}>Overview</button>
        <label className="mp-cf-intensity">Signal intensity <input aria-label="Visual signal intensity" type="range" min=".5" max="2.5" step=".25" value={intensity} onChange={e=>setIntensity(Number(e.target.value))} onPointerUp={e=>logAction("GAIN","Intensity "+e.currentTarget.value+"×")} onKeyUp={e=>{if(e.key.startsWith("Arrow")||e.key==="Home"||e.key==="End")logAction("GAIN","Intensity "+e.currentTarget.value+"×")}}/></label>
      </div>
    </div>
    <div className="mp-cf-stage">
      <canvas ref={canvas} tabIndex={0} aria-label="Interactive 3D evidence field. Select a cluster or record to inspect it without moving the camera. Use Focus selection to center it. Drag or use arrow keys to orbit. Wheel, pinch or use plus and minus to zoom. Cluster and record lists provide keyboard alternatives."/>
      <div className="mp-cf-coordinates"><b>{running?"SIGNAL ANIMATION ACTIVE":"SIGNAL ANIMATION PAUSED"}</b><br/>{graph.clusters.length} {mode==="thinking"?"THEMES":"CATEGORIES"} / {graph.total} RECORDS<br/>{graph.links.length} GRAPH LINKS / {telemetry.zoom.toFixed(1)}× ZOOM<br/>{running?telemetry.signals:0} DISPLAY PULSES · NOT MEASURED ACTIVITY</div>
      {group&&<div className="mp-cf-focus-card"><small>{selected?"RECORD SELECTED":"THEME SELECTED"}</small><strong>{selected?.title??group.name}</strong><span>{selected?selected.category:group.items.length+" evidence records"}</span>{selected?.zones?.[0]&&<span>{zoneInfo(selected.zones[0].id).label} · {selected.zones[0].why}</span>}</div>}
      <div className="mp-cf-key"><span><b>◇</b> actual evidence anchor · electric filaments illustrative</span><span>Select to inspect · Focus selection to center · drag to orbit · pinch / wheel to zoom</span></div>
    </div>
    <EvidenceInstrumentDeck graph={graph} focus={view} telemetry={telemetry} running={running} events={actions} onRecord={inspectRecord} onSource={sourceGroup} onGroup={inspectGroup}/>
    <div className="mp-cf-deck mp-cf-navigation-deck">
      <div className="mp-cf-panel"><h4>{mode==="thinking"?"THINKING THEMES":"SOURCE DISTRIBUTION"}</h4>{graph.clusters.map(c=><button type="button" key={c.name} className="mp-cf-theme" aria-pressed={group?.name===c.name} onClick={()=>inspectGroup(c.name)}><span className="mp-cf-line"><span>{c.name}</span><strong>{c.items.length}</strong></span><span className="mp-cf-meter"><i style={{width:(100*c.items.length/Math.max(1,graph.total))+"%",background:c.color}}/></span></button>)}</div>
      <div className="mp-cf-panel mp-cf-inspector">
        <h4>{selected?"EVIDENCE INSPECTOR":group?"THEME / RECORDS":"INSPECTOR"}</h4>
        {selected?<>
          <strong className="mp-cf-record-title">{selected.title}</strong>
          <p>{selected.category} · {matching.length} existing links</p>
          <div className="mp-cf-inspector-actions">{group&&<button type="button" onClick={()=>inspectGroup(group.name)}>Back to theme</button>}{onFocusBranch&&<button type="button" onClick={()=>{logAction("OPEN",selected.title,selected.id);onFocusBranch(selected.id)}}>Open full evidence</button>}</div>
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


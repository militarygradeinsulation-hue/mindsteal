import {useEffect,useMemo,useState,type ReactNode} from "react";
import type {ConstellationGraph,ConstellationTelemetry} from "./constellation-field.js";
import {actionHeat,actionsInMinute,appendSample,evidenceCoverage,linkRadius,recordTiles,ACTION_ROWS,actionRow,type FieldAction,type FieldFocus,type FieldSample} from "./constellation-instrument-model";
import "./constellation-instrument-deck.css";

type Props={graph:ConstellationGraph;focus:FieldFocus;telemetry:ConstellationTelemetry;running:boolean;events:FieldAction[];onRecord:(id:string)=>void;onSource:(name:string)=>void;onGroup:(name:string)=>void;};
const fmt=(n:number)=>n.toLocaleString();
const pct=(n:number,d:number)=>d?Math.min(100,Math.round(n/d*100)):0;
const tags:Record<string,string>={GRAPH:"tag-sync",SELECT:"tag-match",VIEW:"tag-link",CONTROL:"tag-flag"};
function Pair({name,value}: {name:string;value:ReactNode}){return <div className="mp-id-pair"><span>{name}</span><strong>{value}</strong></div>}
function Meter({value,max,color="#9aabcf"}:{value:number;max:number;color?:string}){return <span className="mp-id-meter"><i style={{width:pct(value,max)+"%",background:color}}/></span>}
function Panel({title,extra,children}:{title:string;extra?:ReactNode;children:ReactNode}){return <section className="mp-id-panel"><div className="mp-id-heading"><h4>{title}</h4>{extra}</div>{children}</section>}
function Radius({model,onGroup}:{model:ReturnType<typeof linkRadius>;onGroup:(name:string)=>void}){
  const {axes,links,label,endpoints}=model;
  const n=Math.max(3,axes.length),max=Math.max(1,...axes.map(a=>a.count)),R=45,cx=74,cy=60;
  const point=(i:number,scale:number)=>[cx+Math.cos(-Math.PI/2+2*Math.PI*i/n)*R*scale,cy+Math.sin(-Math.PI/2+2*Math.PI*i/n)*R*scale];
  const poly=(r:number)=>Array.from({length:n},(_,i)=>point(i,r).join(",")).join(" ");
  const shape=Array.from({length:n},(_,i)=>point(i,(axes[i]?.count??0)/max).join(",")).join(" ");
  return <><svg className="mp-id-radar" viewBox="0 0 148 120" role="img" aria-label={label+": "+axes.map(x=>x.name+" "+x.count).join(", ")}><title>{label}</title>{[.25,.5,.75,1].map(r=><polygon key={r} points={poly(r)} fill="none" stroke="#303640" strokeWidth=".65"/>)}{axes.map((a,i)=>{const p=point(i,1),t=point(i,1.19);return <g key={a.name}><line x1={cx} y1={cy} x2={p[0]} y2={p[1]} stroke="#343c4a" strokeWidth=".7"/><text x={t[0]} y={t[1]+3} textAnchor="middle" fill="#aab2be" fontSize="7">{String(i+1).padStart(2,"0")}</text></g>})}<polygon points={shape} fill="#99c2df22" stroke="#a9c9e4" strokeWidth="1.3"/>{axes.map((a,i)=>{const p=point(i,a.count/max);return <circle key={a.name} cx={p[0]} cy={p[1]} r="2" fill={a.color}/>})}</svg><Pair name="Graph links in scope" value={links}/><Pair name={label} value={endpoints}/><div className="mp-id-list mp-id-radius-list">{axes.map((x,i)=><button type="button" className="mp-id-row-button" key={x.name} onClick={()=>onGroup(x.name)} disabled={x.name==="Other groups"} title={x.name}><span>{String(i+1).padStart(2,"0")} · {x.name}</span><b>{x.count}</b></button>)}</div></>
}
function Trace({series,running,telemetry}:{series:FieldSample[];running:boolean;telemetry:ConstellationTelemetry}){
  const width=148,height=50,peak=Math.max(1,...series.map(x=>x.signals)),points=series.map((x,i)=>[(i+40-series.length)*width/39,height-5-(height-10)*x.signals/peak].join(",")).join(" ");
  return <>
    <svg className="mp-id-trace" viewBox="0 0 148 50" role="img" aria-label="Recent sampled decorative display pulses per frame">
      {[10,25,40].map(y=><line key={y} x1="0" y1={y} x2="148" y2={y} stroke="#2a3039" strokeWidth=".7"/>)}
      {series.length>0&&<><polyline points={points} fill="none" stroke="#bfc6d2" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"/><circle cx="148" cy={height-5-(height-10)*series[series.length-1].signals/peak} r="2" fill="#e1d2b0"/></>}
    </svg>
    <div className="mp-id-readout">{fmt(running?telemetry.signals:0)}</div><small>DISPLAY PULSES / SAMPLED FRAME</small>
    <Pair name="Peak in trace" value={fmt(Math.max(0,...series.map(x=>x.signals)))}/>
    <Pair name="Sampled FPS" value={running?telemetry.fps:"Paused"}/>
    <Gauge zoom={telemetry.zoom}/>
  </>
}
function Gauge({zoom}:{zoom:number}){
  const progress=Math.max(0,Math.min(1,(zoom-.5)/7.5)),a=Math.PI*(1-progress),nx=70+43*Math.cos(a),ny=57-43*Math.sin(a);
  return <div className="mp-id-gauge"><svg viewBox="0 0 140 74" role="img" aria-label={"Camera zoom "+zoom.toFixed(1)+" times, range 0.5 to 8"}><path d="M 16 57 A 54 54 0 0 1 124 57" fill="none" stroke="#292d38" strokeWidth="8" pathLength="100"/><path d="M 16 57 A 54 54 0 0 1 124 57" fill="none" stroke="#dcb168" strokeWidth="8" pathLength="100" strokeDasharray={`${progress*100} 100`}/><line x1="70" y1="57" x2={nx} y2={ny} stroke="#dce0e5" strokeWidth="1.5"/><circle cx="70" cy="57" r="3" fill="#dce0e5"/><text x="70" y="45" fontSize="16" textAnchor="middle" fill="#e2e3eb">{zoom.toFixed(1)}×</text></svg><small>CAMERA ZOOM · 0.5–8×</small></div>
}
export function EvidenceInstrumentDeck({graph,focus,telemetry,running,events,onRecord,onSource,onGroup}:Props){
  const coverage=useMemo(()=>evidenceCoverage(graph),[graph]);
  const linkTypes=useMemo(()=>{const counts=new Map<string,number>();for(const link of graph.links)counts.set(link.kind,(counts.get(link.kind)??0)+1);return [...counts].sort((a,b)=>b[1]-a[1])},[graph]);
  const radius=useMemo(()=>linkRadius(graph,focus),[graph,focus]);
  const tiles=useMemo(()=>recordTiles(graph,focus),[graph,focus]);
  const [heatMode,setHeatMode]=useState<"records"|"actions">("records");
  const [now,setNow]=useState(()=>Date.now());
  const [series,setSeries]=useState<FieldSample[]>([]);
  useEffect(()=>{const interval=window.setInterval(()=>setNow(Date.now()),10000);return()=>window.clearInterval(interval)},[]);
  useEffect(()=>{setNow(Date.now())},[events]);
  useEffect(()=>{setSeries(s=>appendSample(s,telemetry,Date.now(),running))},[telemetry,running]);
  const heat=useMemo(()=>actionHeat(events,now),[events,now]);
  const recent=actionsInMinute(events,now);
  const focusName=focus.kind==="record"?graph.nodeMap.get(focus.id)?.n.title:focus.kind==="group"?focus.name:"Overview";
  return <section className="mp-cf-instruments" aria-label="Live evidence field instrumentation">
    <div className="mp-id-strip"><strong>FIELD INSTRUMENTATION</strong><span>{running?"DISPLAY ACTIVE":"DISPLAY PAUSED"} · {recent} LOCAL ACTIONS / 60S</span></div>
    <div className="mp-id-grid">
      <Panel title="RUN LOG" extra={<small>{events.length} LOCAL</small>}>
        <div className="activity-stream-wrap"><div className="stream-feed" role="log" aria-label="Local interaction history" aria-live="off">
          {events.map(e=><div className="stream-row" key={e.id}><span className="stream-time">{new Date(e.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false})}</span><span className={"stream-tag "+tags[actionRow(e.kind)]}>{e.kind}</span>{e.recordId&&graph.nodeMap.has(e.recordId)?<button type="button" className="stream-msg" onClick={()=>onRecord(e.recordId!)} title={e.message}>{e.message}</button>:<span className="stream-msg" title={e.message}>{e.message}</span>}</div>)}
          {!events.length&&<small>No field interactions yet.</small>}
        </div></div>
        <Pair name="Actions / last 60s" value={recent}/><small>Local graph interactions only</small>
      </Panel>
      <Panel title="SOURCE LEDGER" extra={<small>{coverage.ledger.count} TYPES</small>}>
        <div className="mp-id-list">{coverage.ledger.rows.map(([name,count],i)=><button type="button" key={name} className="mp-id-bar-button" onClick={()=>onSource(name)} title={`Open source category ${name}`}><span><b>{name}</b><em>{count}</em></span><Meter value={count} max={graph.total} color={i===0?"#c8aa68":"#8497b6"}/></button>)}{!coverage.ledger.rows.length&&<small>No evidence records.</small>}</div>
        <div className="mp-id-rule"/><Pair name="Mapped theme records" value={coverage.mapped}/><Meter value={coverage.mapped} max={graph.total} color="#c8aa68"/>
        <Pair name="Unclassified" value={coverage.unmapped}/><Pair name="Total records" value={graph.total}/><small>Counts from loaded evidence</small>
      </Panel>
      <Panel title="LINK RADIUS"><Radius model={radius} onGroup={onGroup}/></Panel>
      <Panel title="ACTION HEAT">
        <div className="mp-id-switch"><button type="button" aria-pressed={heatMode==="records"} onClick={()=>setHeatMode("records")}>Records</button><button type="button" aria-pressed={heatMode==="actions"} onClick={()=>setHeatMode("actions")}>Actions</button></div>
        <div className="matrix-wall-wrap"><div className="matrix-wall-header">{heatMode==="records"?"EVIDENCE WALL":"LOCAL ACTION HISTORY"}</div>
          {heatMode==="records"?<div className="matrix-tiles" aria-label="Selectable evidence cells">{Array.from({length:112},(_,i)=>{const tile=tiles[i];return tile?<button type="button" key={tile.id} title={tile.title+" · "+tile.category} aria-label={"Inspect "+tile.title} aria-pressed={tile.selected} className={"matrix-tile "+(tile.selected?"active-pink":tile.linked&&tile.mapped?"active-cyan":tile.linked?"active-blue":tile.mapped?"active-purple":"mp-id-unmapped")} onClick={()=>onRecord(tile.id)}/>:<span key={"empty"+i} className="matrix-tile mp-id-empty" aria-hidden="true"/>})}</div>:<div className="mp-id-heat-actions">{heat.map((row,i)=><div className="mp-id-heat-row" key={ACTION_ROWS[i]}><small>{ACTION_ROWS[i]}</small><div>{row.map((count,j)=><span key={j} className="matrix-tile" title={ACTION_ROWS[i]+": "+count+" actions / 10s"} style={{background:count?`rgba(147,200,224,${Math.min(1,.24+count*.18)})`:"#222832"}}/>)}</div></div>)}</div>}
        </div>
        <div className="mp-id-scale"><span>{heatMode==="records"?"LOADED":"−4m 40s"}</span><span>{heatMode==="records"?tiles.length+" CELLS":"NOW"}</span></div><Pair name="Linked records" value={coverage.linked.size}/><Pair name="Unlinked records" value={coverage.unlinked}/><Pair name="Theme matched" value={coverage.mapped}/><Pair name="Unclassified" value={coverage.unmapped}/>
        <small>{heatMode==="records"?"Cyan: linked & mapped · blue: linked · violet: mapped · pink: selected.":"Each column is a real 10-second interval."}</small>
      </Panel>
      <Panel title="THROUGHPUT"><Trace series={series} running={running} telemetry={telemetry}/></Panel>
      <Panel title="FIELD STATUS">
        <div className="mp-id-status"><span>GRAPH</span><b className={graph.total?"mp-id-on":""}>{graph.total?"LOADED":"EMPTY"}</b></div><div className="mp-id-status"><span>RENDERER</span><b className={running?"mp-id-on":""}>{running?"RUNNING":"PAUSED"}</b></div><div className="mp-id-status"><span>FOCUS</span><b title={focusName??"Overview"}>{focusName??"Overview"}</b></div>
        <div className="mp-id-rule"/><Pair name="Evidence linked" value={pct(coverage.linked.size,graph.total)+"%"}/><Meter value={coverage.linked.size} max={graph.total} color="#88c3d5"/><Pair name="Theme matched" value={pct(coverage.mapped,graph.total)+"%"}/><Meter value={coverage.mapped} max={graph.total} color="#b4a1c6"/>
        <Pair name="Relationships" value={fmt(graph.links.length)}/><Pair name="Cross-group bundles" value={graph.bridges.length}/><Pair name="Field groups" value={graph.clusters.length}/><Pair name="Decorative vertices" value={fmt(graph.vertices)}/>{linkTypes.slice(0,4).map(([name,count])=><Pair key={name} name={name} value={count}/>)}<small>Display state, not autonomous agent status</small>
      </Panel>
    </div>
    <div className="mp-id-foot">Source: loaded evidence graph and this view's local interaction events. Signal counts show decorative animation, not brain measurements or backend throughput. No agent, access-permission, or spend telemetry is reported.</div>
  </section>
}

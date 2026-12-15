import { useId, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Minus, Plus, RotateCcw } from "lucide-react";
import { timeLayout, buildSpatialScene, DEFAULT_CAMERA, normalizeCamera, projectPoint, isTrailEdge, type Camera } from "@/lib/mindprint/spatial-investigation";
import type { LayerId, SceneFilter, SceneRecord } from "@/lib/mindprint/intelligence-view";

type Props={
  records:SceneRecord[];filter:SceneFilter;page:number;selectedId:string|null;fitToken:number;trailIds:readonly string[];
  onLayer:(id:LayerId)=>void;onRecord:(id:string)=>void;
};
const short=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s;

export function SpatialIntelligenceCanvas({records,filter,page,selectedId,fitToken,trailIds,onLayer,onRecord}:Props){
  const box=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState({width:760,height:460});
  const [camera,setCamera]=useState<Camera>(DEFAULT_CAMERA);
  const [center,setCenter]=useState(true);
  const [expanded,setExpanded]=useState(false);
  const touches=useRef(new Map<number,{x:number;y:number}>());
  useEffect(()=>{
    const svg=box.current?.querySelector("svg.mp-iv-svg");
    if(!(svg instanceof SVGSVGElement))return;
    let frame=0,delta=0;
    const wheel=(event:WheelEvent)=>{
      if(!event.deltaY)return;
      event.preventDefault();
      const unit=event.deltaMode===1?16:event.deltaMode===2?300:1;
      delta+=event.deltaY*unit;
      if(!frame)frame=requestAnimationFrame(()=>{
        const factor=Math.exp(-Math.max(-240,Math.min(240,delta))*.0017);
        setCamera(c=>normalizeCamera({...c,zoom:c.zoom*factor}));frame=0;delta=0;
      });
    };
    svg.addEventListener("wheel",wheel,{passive:false});
    return ()=>{svg.removeEventListener("wheel",wheel);cancelAnimationFrame(frame)};
  },[]);
  const drag=useRef<{id:number;x:number;y:number;moved:boolean}|null>(null);
  const suppressClick=useRef(false);
  const gradient=useId().replace(/[^a-z0-9]/gi,"");
  const [chronological,setChronological]=useState(false);
  const [hover,setHover]=useState<string|null>(null);
  const base=useMemo(()=>buildSpatialScene(records,filter,page,selectedId,trailIds),[records,filter,page,selectedId,trailIds]);
  const timeline=useMemo(()=>chronological?timeLayout(base,records):null,[base,chronological,records]);
  const scene=timeline?.layout??base;
  const detail=records.find(r=>r.id===hover);
  const viewCamera=useMemo(()=>chronological?{...camera,zoom:camera.zoom*.77}:camera,[camera,chronological]);
  useEffect(()=>{const el=box.current;if(!el)return;const measure=()=>{const b=el.getBoundingClientRect();if(b.width&&b.height)setSize({width:Math.round(b.width),height:Math.round(b.height)});};measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[]);
  useEffect(()=>{setCamera(DEFAULT_CAMERA);},[fitToken]);
  useEffect(()=>{if(selectedId)setCenter(true)},[selectedId]);
  const move=(yaw:number,pitch:number,zoom=0)=>setCamera(c=>normalizeCamera({yaw:c.yaw+yaw,pitch:c.pitch+pitch,zoom:c.zoom+zoom}));
  const points=useMemo(()=>new Map(scene.nodes.map(n=>[n.id,projectPoint(n.point,viewCamera,size.width,size.height)])),[scene,viewCamera,size]);
  const target=center&&selectedId?points.get(selectedId):null;
  const offset=target?"translate("+(size.width/2-target.x)+" "+(size.height/2-target.y)+")":timeline&&size.width<490?"translate(24 0)":undefined;
  const ordered=useMemo(()=>[...scene.nodes].sort((a,b)=>points.get(a.id)!.depth-points.get(b.id)!.depth),[scene,points]);
  const connected=useMemo(()=>new Set(scene.edges.filter(e=>e.kind==="capture"&&(e.a===selectedId||e.b===selectedId)).flatMap(e=>[e.a,e.b])),[scene,selectedId]);
  // Reserve label areas in priority order so distant records cannot obscure a selection.
  const labels=useMemo(()=>{
    const slots:{x:number;y:number;w:number}[]=[];
    const result=new Map<string,number>();
    const rank=(n:typeof ordered[number])=>n.id===selectedId?0:trailIds.includes(n.id)?1:n.kind==="layer"?2:connected.has(n.id)?3:4;
    for(const n of [...ordered].sort((a,b)=>rank(a)-rank(b))){
      if(rank(n)===4&&camera.zoom<=1.55)continue;
      const p=points.get(n.id)!,w=Math.min(n.title.length,n.kind==="layer"?20:28)*3.3+5;
      for(const dy of [28,-19,44,-35]){
        const y=p.y+dy;
        if(slots.some(s=>Math.abs(y-s.y)<15&&Math.abs(p.x-s.x)<s.w+w))continue;
        if(ordered.some(other=>{const q=points.get(other.id)!;return Math.abs(y-4-q.y)<(other.kind==="layer"?15:9)&&Math.abs(p.x-q.x)<w+5}))continue;
        result.set(n.id,dy);slots.push({x:p.x,y,w});break;
      }
    }
    return result;
  },[points,ordered,selectedId,connected,trailIds,camera.zoom]);
  function pointerDown(e:ReactPointerEvent<SVGSVGElement>){
    if(e.pointerType==="touch"){
      touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.current.size>1){drag.current=null;suppressClick.current=true;return;}
    }
    if(e.button!==0||!e.isPrimary)return;
    suppressClick.current=false;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }
  function pointerMove(e:ReactPointerEvent<SVGSVGElement>){
    const fingers=touches.current;
    if(fingers.has(e.pointerId)){
      const distance=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
      const before=fingers.size===2?distance():0;
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(before>4){const factor=distance()/before;setCamera(c=>normalizeCamera({...c,zoom:c.zoom*factor}));return;}
    }
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.moved&&Math.hypot(dx,dy)<4)return;
    d.moved=true;suppressClick.current=true;d.x=e.clientX;d.y=e.clientY;
    if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);
    move(dx*.008,dy*.008);
  }
  function pointerEnd(e:ReactPointerEvent<SVGSVGElement>){
    touches.current.delete(e.pointerId);
    if(drag.current?.id!==e.pointerId)return;
    drag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  }
  return <div ref={box} className={"mp-iv-canvas mp-iv-spatial"+(expanded?" mp-iv-wide":"")} data-testid="spatial-intelligence-canvas">
    <div className="mp-iv-canvas-label"><span className="mp-iv-dot"/> SPATIAL EXPLORATION<small>{scene.recordCount} of {scene.availableCount} matching records</small></div>
    <div className="mp-iv-zoom mp-iv-spatial-controls" role="group" aria-label="Spatial camera controls">
      <button type="button" aria-label="Rotate left" onClick={()=>move(-.25,0)}><ArrowLeft size={16}/></button>
      <button type="button" aria-label="Rotate right" onClick={()=>move(.25,0)}><ArrowRight size={16}/></button>
      <button type="button" aria-label="Tilt up" onClick={()=>move(0,-.18)}><ArrowUp size={16}/></button>
      <button type="button" aria-label="Tilt down" onClick={()=>move(0,.18)}><ArrowDown size={16}/></button>
      <button type="button" aria-label="Spatial zoom in" onClick={()=>move(0,0,.2)}><Plus size={16}/></button>
      <button type="button" aria-label="Spatial zoom out" onClick={()=>move(0,0,-.2)}><Minus size={16}/></button>
      <button type="button" aria-label="Reset spatial camera" onClick={()=>{setCenter(false);setCamera(DEFAULT_CAMERA)}}><RotateCcw size={15}/></button>
      <span>{Math.round(camera.zoom*100)}%</span>
      <button type="button" title="Center selection" aria-label="Center selection" aria-pressed={center} onClick={()=>setCenter(!center)}><Crosshair size={15}/></button>
      <button type="button" title="Expand graph" aria-label="Expand graph" aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?"−":"⛶"}</button>
    </div>
    <button type="button" className="mp-time-mode" aria-pressed={chronological} onClick={()=>{setChronological(!chronological);setCenter(false);setCamera(DEFAULT_CAMERA)}}>By year</button>
    <svg width="100%" height="100%" viewBox={"0 0 "+size.width+" "+size.height} className="mp-iv-svg" role="group" aria-label="Rotatable three-dimensional professional evidence graph" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}>
      <defs>
       {[...new Set(ordered.map(n=>n.color))].map(color=><radialGradient key={color} id={gradient+color.slice(1)} cx=".33" cy=".28" r=".78">
        <stop offset="0" stopColor="#fff"/><stop offset=".42" stopColor={color}/><stop offset="1" stopColor={color} stopOpacity=".4"/>
       </radialGradient>)}
      </defs>
      <g transform={offset}>
      {timeline?.lanes.map((lane,i,lanes)=>{
        const a=projectPoint({x:lane.x,y:1.29,z:0},viewCamera,size.width,size.height),b=projectPoint({x:lane.x,y:-1.25,z:0},viewCamera,size.width,size.height);
        const spacing=Math.max(1,Math.ceil(45*lanes.length/(Math.min(size.width,size.height)*.54*camera.zoom)));
        return <g key={lane.year??"undated"} pointerEvents="none"><line x1={a.x} x2={b.x} y1={a.y} y2={b.y} stroke="#96cced" strokeOpacity=".25" strokeDasharray="2 4"/>
          {(i%spacing===0||lane.year===null)&&<text x={a.x} y={a.y-8} fill="#b5dffc" fontSize="10" textAnchor="middle">{lane.year??"Undated"}</text>}</g>
      })}
      {!timeline&&[1,1.6,2.2].map(r=>{
        const ring=Array.from({length:65},(_,i)=>{const a=i*Math.PI/32;return projectPoint({x:Math.cos(a)*r,y:-.92,z:Math.sin(a)*r},camera,size.width,size.height);});
        return <polyline key={r} points={ring.map(p=>p.x+","+p.y).join(" ")} stroke="#946a49" strokeOpacity=".18" fill="none" strokeDasharray="3 6"/>;
      })}
      {scene.edges.map((e,i)=>{
        const a=points.get(e.a)!,b=points.get(e.b)!;
        const trail=isTrailEdge(e,trailIds),active=e.kind==="capture"&&(e.a===selectedId||e.b===selectedId||e.a===hover||e.b===hover);
        return <line className={trail||active?"mp-flow":undefined} key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={trail?"#fff3d6":e.kind==="capture"?"#f7a76a":"#83674e"} strokeWidth={trail?3:active?2:1} strokeOpacity={trail?1:active?0.95:e.kind==="capture"?0.54:0.22} strokeDasharray={e.kind==="membership"?"3 4":undefined}/>;
      })}
      {ordered.map(n=>{
        const p=points.get(n.id)!,hub=n.kind==="layer",active=selectedId===n.recordId&&n.kind==="record",traced=trailIds.includes(n.id),lit=active||traced||connected.has(n.id);
        const radius=(hub?(timeline?6:10):lit?7:4.5)*Math.max(.8,Math.min(1.45,p.perspective));
        const label=timeline&&hub?undefined:labels.get(n.id)??(active?28:undefined);
        const activate=()=>{if(n.kind==="layer")onLayer(n.layer);else {setExpanded(false);onRecord(n.recordId!);}};
        return <g key={n.id} role="button" tabIndex={0} aria-label={n.title+", "+n.subtitle} aria-pressed={n.kind==="record"?active:undefined} className="mp-iv-node" onPointerEnter={()=>setHover(n.recordId??null)} onPointerLeave={()=>setHover(null)} onFocus={()=>setHover(n.recordId??null)} onBlur={()=>setHover(null)} transform={"translate("+p.x+" "+p.y+")"} onClick={()=>{if(!suppressClick.current)activate();suppressClick.current=false;}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}}}>
          <title>{n.title} — {n.subtitle}</title>
          <circle r={radius*2.2} fill={n.color} opacity={lit?.22:.08} pointerEvents="none"/>
          {active&&<circle r={radius+10} fill="none" stroke={n.color} strokeDasharray="4 4"/>}
          <circle r={radius+8} fill="transparent"/>
          {(hub||lit)&&<circle r={radius+4} fill="none" stroke={traced?"#fff3d6":n.color} strokeOpacity=".6" strokeWidth={lit?1.5:1}/>}
          <circle r={radius} fill={traced?"#fff3d6":"url(#"+gradient+n.color.slice(1)+")"} fillOpacity={hub||lit?1:.76} stroke="#181512" strokeWidth="1.2"/>
          {timeline&&hub&&<text x={-9} y={3} textAnchor="end" fontSize={size.width<490?9:11} paintOrder="stroke" stroke="#080c11" strokeWidth="3" fill={n.color}>{size.width<490?({communication:"Comms",decisions:"Decisions",affiliations:"Groups"} as Partial<Record<LayerId,string>>)[n.layer]??n.title:n.title}</text>}
          {label&&<text y={label} textAnchor="middle" fontSize={hub?11:10} fontWeight={hub?650:500} paintOrder="stroke" stroke="#10100f" strokeWidth="3" fill={lit?"#fff4e4":n.color}>{short(n.title,hub?20:28)}</text>}
        </g>;
      })}
      </g>
    </svg>
    {detail&&<div className="mp-point-preview"><strong>{detail.title}</strong><div>{detail.sourceName} · {detail.year??"Undated"}</div>{short(detail.detail,155)}</div>}
    <div className="mp-iv-spatial-guide"><Crosshair size={13}/> {timeline?"Record years in order · Rotate to separate overlapping records":"Drag to orbit · Scroll or pinch to zoom · Select to inspect"}</div>
    <div className="mp-iv-canvas-legend"><span><i/> Exact saved-source link</span><span><i className="mp-iv-dashed"/> Layer membership</span><span>Spatial position is layout only.</span></div>
  </div>;
}

import { useEffect, useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Minus, Plus, RotateCcw, Focus, GitBranch, Mouse, ScanLine } from "lucide-react";
import { buildSpatialScene, DEFAULT_CAMERA, normalizeCamera, projectPoint, isTrailEdge, zoomCameraAt, panCamera, centerCameraOn, wheelZoomFactor, type Camera } from "@/lib/mindprint/spatial-investigation";
import type { LayerId, SceneFilter, SceneRecord } from "@/lib/mindprint/intelligence-view";

type Props={
  records:SceneRecord[];filter:SceneFilter;page:number;selectedId:string|null;fitToken:number;trailIds:readonly string[];
  onLayer:(id:LayerId)=>void;onRecord:(id:string)=>void;
};
const short=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s;

export function SpatialIntelligenceCanvas({records,filter,page,selectedId,fitToken,trailIds,onLayer,onRecord}:Props){
  const box=useRef<HTMLDivElement>(null),svg=useRef<SVGSVGElement>(null);
  const uid=useId().replace(/:/g,"");
  const [size,setSize]=useState({width:760,height:460});
  const [camera,setCamera]=useState<Camera>(DEFAULT_CAMERA);
  const [sourceOnly,setSourceOnly]=useState(false);
  const [labels,setLabels]=useState(true);
  const [hoverId,setHoverId]=useState<string|null>(null);
  const [dragMode,setDragMode]=useState<"orbit"|"pan">("orbit");
  const touches=useRef(new Map<number,{x:number;y:number}>());
  const pinch=useRef<{distance:number;x:number;y:number}|null>(null);
  const drag=useRef<{id:number;x:number;y:number;moved:boolean;pan:boolean}|null>(null);
  const suppressClick=useRef(false);
  const scene=useMemo(()=>buildSpatialScene(records,filter,page,selectedId,trailIds,sourceOnly),[records,filter,page,selectedId,trailIds,sourceOnly]);
  const selected=records.find(r=>r.id===selectedId);
  const relatedCount=selected?.sourceKey?records.filter(r=>r.id!==selected.id&&r.sourceKey===selected.sourceKey).length:0;
  const captureCount=scene.edges.filter(e=>e.kind==="capture").length;
  const selectedNode=scene.nodes.find(n=>n.recordId===selectedId);
  useEffect(()=>{const el=box.current;if(!el)return;const measure=()=>{const b=el.getBoundingClientRect();if(b.width&&b.height)setSize({width:Math.round(b.width),height:Math.round(b.height)});};measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[]);
  useEffect(()=>{setCamera(DEFAULT_CAMERA);setSourceOnly(false);},[fitToken]);
  useEffect(()=>{if(!selected?.sourceKey)setSourceOnly(false);},[selected?.sourceKey]);
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{e.preventDefault();e.stopPropagation();const b=el.getBoundingClientRect();const x=e.clientX-b.left,y=e.clientY-b.top;setCamera(c=>zoomCameraAt(c,wheelZoomFactor(e.deltaY,e.deltaMode,b.height),x,y,b.width,b.height));};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[]);
  const move=(yaw:number,pitch:number)=>setCamera(c=>normalizeCamera({...c,yaw:c.yaw+yaw,pitch:c.pitch+pitch}));
  const zoom=(factor:number)=>setCamera(c=>zoomCameraAt(c,factor,size.width/2,size.height/2,size.width,size.height));
  const points=useMemo(()=>new Map(scene.nodes.map(n=>[n.id,projectPoint(n.point,camera,size.width,size.height)])),[scene,camera,size]);
  const ordered=useMemo(()=>[...scene.nodes].sort((a,b)=>points.get(a.id)!.depth-points.get(b.id)!.depth),[scene,points]);
  const connected=useMemo(()=>new Set(scene.edges.filter(e=>e.kind==="capture"&&(e.a===selectedId||e.b===selectedId)).flatMap(e=>[e.a,e.b])),[scene,selectedId]);
  const focusSelected=()=>{if(selectedNode)setCamera(c=>centerCameraOn(c,selectedNode.point,size.width,size.height));};
  const local=(x:number,y:number)=>{const b=svg.current!.getBoundingClientRect();return{x:x-b.left,y:y-b.top};};
  function pointerDown(e:ReactPointerEvent<SVGSVGElement>){
    if(e.pointerType==="touch"){
      touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.current.size===2){const [a,b]=[...touches.current.values()];pinch.current={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2};drag.current=null;suppressClick.current=true;e.currentTarget.setPointerCapture(e.pointerId);return;}
    }
    if((e.button!==0&&e.button!==1)||!e.isPrimary)return;
    suppressClick.current=false;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,pan:dragMode==="pan"||e.shiftKey||e.button===1};
  }
  function pointerMove(e:ReactPointerEvent<SVGSVGElement>){
    if(touches.current.has(e.pointerId))touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch.current&&touches.current.size===2){
      const [a,b]=[...touches.current.values()],prev=pinch.current;
      const next={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      const p=local(prev.x,prev.y);pinch.current=next;
      setCamera(c=>panCamera(zoomCameraAt(c,next.distance/prev.distance,p.x,p.y,size.width,size.height),next.x-prev.x,next.y-prev.y,size.width,size.height));return;
    }
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.moved&&Math.hypot(dx,dy)<4)return;
    d.moved=true;suppressClick.current=true;d.x=e.clientX;d.y=e.clientY;
    if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);
    if(d.pan)setCamera(c=>panCamera(c,dx,dy,size.width,size.height));else move(dx*.008,dy*.008);
  }
  function pointerEnd(e:ReactPointerEvent<SVGSVGElement>){
    touches.current.delete(e.pointerId);if(touches.current.size<2)pinch.current=null;
    if(drag.current?.id===e.pointerId)drag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  }
  const hovered=scene.nodes.find(n=>n.id===hoverId);
  return <div ref={box} className="mp-iv-canvas mp-iv-spatial mp-iv-spatial-enhanced" data-testid="spatial-intelligence-canvas">
    <div className="mp-iv-canvas-label"><span className="mp-iv-dot"/> SPATIAL INTELLIGENCE<small>{scene.recordCount} / {scene.availableCount} records · {captureCount} exact source links</small></div>
    <div className="mp-iv-zoom mp-iv-spatial-controls" role="group" aria-label="Spatial camera controls">
      <button type="button" aria-label="Rotate left" title="Rotate left" onClick={()=>move(-.25,0)}><ArrowLeft size={15}/></button>
      <button type="button" aria-label="Rotate right" title="Rotate right" onClick={()=>move(.25,0)}><ArrowRight size={15}/></button>
      <button type="button" aria-label="Tilt up" title="Tilt up" onClick={()=>move(0,-.18)}><ArrowUp size={15}/></button>
      <button type="button" aria-label="Tilt down" title="Tilt down" onClick={()=>move(0,.18)}><ArrowDown size={15}/></button>
      <button type="button" aria-label="Spatial zoom in" onClick={()=>zoom(1.22)}><Plus size={15}/></button>
      <button type="button" aria-label="Spatial zoom out" onClick={()=>zoom(1/1.22)}><Minus size={15}/></button>
      <button type="button" aria-label="Reset spatial camera" onClick={()=>setCamera(DEFAULT_CAMERA)}><RotateCcw size={14}/></button>
      <output className="mp-iv-spatial-scale" aria-label="Spatial zoom level">{Math.round(camera.zoom*100)}%</output>
    </div>
    <div className="mp-iv-spatial-tools" role="group" aria-label="Spatial investigation tools">
      <button type="button" aria-pressed={dragMode==="pan"} onClick={()=>setDragMode(m=>m==="pan"?"orbit":"pan")}><Crosshair size={13}/>{dragMode==="pan"?"Pan":"Orbit"}</button>
      <button type="button" aria-pressed={labels} onClick={()=>setLabels(v=>!v)}><ScanLine size={13}/> Labels</button>
      <button type="button" disabled={!selectedNode} onClick={focusSelected}><Focus size={13}/> Focus</button>
      <button type="button" disabled={!selected?.sourceKey} aria-pressed={sourceOnly} onClick={()=>{setSourceOnly(v=>!v);setCamera(DEFAULT_CAMERA);}}><GitBranch size={13}/> Source only</button>
    </div>
    <svg ref={svg} width="100%" height="100%" viewBox={"0 0 "+size.width+" "+size.height} className="mp-iv-svg" role="group" aria-label="Rotatable three-dimensional professional evidence graph" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onPointerLeave={()=>setHoverId(null)}>
      <defs>
        <pattern id={uid+"grid"} width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#8d7a67" opacity=".24"/></pattern>
        <radialGradient id={uid+"core"}><stop offset="0" stopColor="#c77943" stopOpacity=".22"/><stop offset="1" stopColor="#c77943" stopOpacity="0"/></radialGradient>
      </defs>
      <rect width={size.width} height={size.height} fill={"url(#"+uid+"grid)"}/>
      <circle cx={size.width/2} cy={size.height/2} r={Math.min(size.width,size.height)*.45} fill={"url(#"+uid+"core)"}/>
      {[.7,1.15,1.6,2.05].map(r=>{
        const ring=Array.from({length:65},(_,i)=>{const a=i*Math.PI/32;return projectPoint({x:Math.cos(a)*r,y:-.92,z:Math.sin(a)*r},camera,size.width,size.height);});
        return <polyline key={r} points={ring.map(p=>p.x+","+p.y).join(" ")} stroke="#ba845c" strokeOpacity=".22" fill="none" strokeDasharray={r===1.15?undefined:"3 6"}/>;
      })}
      {Array.from({length:12},(_,i)=>{const a=i*Math.PI/6,p=projectPoint({x:0,y:-.92,z:0},camera,size.width,size.height),q=projectPoint({x:Math.cos(a)*2.05,y:-.92,z:Math.sin(a)*2.05},camera,size.width,size.height);return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#946a49" strokeOpacity=".13"/>;})}
      {scene.edges.map((e,i)=>{
        const a=points.get(e.a)!,b=points.get(e.b)!;
        const trail=isTrailEdge(e,trailIds),active=e.kind==="capture"&&(e.a===selectedId||e.b===selectedId||e.a===hoverId||e.b===hoverId);
        const strong=trail||active,muted=!!selectedId&&!strong;
        return <g key={i} pointerEvents="none">
          {strong&&<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef995e" strokeOpacity=".14" strokeWidth="9"/>}
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={trail?"#fff3d6":e.kind==="capture"?"#f7a76a":"#96765c"} strokeWidth={trail?3:active?2.5:1} strokeOpacity={trail?1:active?.95:e.kind==="capture"?muted?.18:.64:muted?.10:.26} strokeDasharray={e.kind==="membership"?"3 4":undefined}/>
        </g>;
      })}
      {ordered.map(n=>{
        const p=points.get(n.id)!,hub=n.kind==="layer",active=selectedId===n.recordId&&n.kind==="record",traced=trailIds.includes(n.id),lit=active||traced||connected.has(n.id)||hoverId===n.id;
        const radius=(hub?12:lit?8:5.5)*Math.max(.8,Math.min(1.6,p.perspective));
        const label=hub||lit||(labels&&camera.zoom>=1.25);
        const opacity=selectedId&&!hub&&!lit?.38:1;
        const activate=()=>n.kind==="layer"?onLayer(n.layer):onRecord(n.recordId!);
        return <g key={n.id} role="button" tabIndex={0} aria-label={n.title+", "+n.subtitle} aria-pressed={n.kind==="record"?active:undefined} className="mp-iv-node" transform={"translate("+p.x+" "+p.y+")"} opacity={opacity} onPointerEnter={()=>setHoverId(n.id)} onPointerLeave={()=>setHoverId(null)} onClick={()=>{if(!suppressClick.current)activate();suppressClick.current=false;}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}}}>
          <title>{n.title} — {n.subtitle}</title>
          <circle r={radius+10} fill="transparent"/>
          {(hub||lit)&&<circle r={radius+7} fill={n.color} fillOpacity=".08" stroke={n.color} strokeOpacity=".26" strokeWidth="1"/>}
          {(hub||lit)&&<circle r={radius+3} fill="none" stroke={traced?"#fff3d6":n.color} strokeOpacity=".85" strokeWidth={lit?1.8:1}/>}
          {n.layer==="sources"&&!hub?<rect x={-radius*.8} y={-radius*.8} width={radius*1.6} height={radius*1.6} rx="2" fill={n.color} transform="rotate(45)" stroke="#171512"/>:n.layer==="review"&&!hub?<path d={"M0 "+(-radius)+" L"+radius+" "+radius+" L"+(-radius)+" "+radius+" Z"} fill={n.color} stroke="#171512"/>:<circle r={radius} fill={traced?"#fff3d6":n.color} fillOpacity={hub||lit?1:.82} stroke="#181512" strokeWidth="1.2"/>}
          <circle cx={-radius*.25} cy={-radius*.3} r={radius*.22} fill="#fff3df" fillOpacity=".8"/>
          {label&&<text y={radius+15} textAnchor="middle" fontSize={hub?12:10.5} fontWeight={hub?700:550} paintOrder="stroke" stroke="#10100f" strokeWidth="4" fill={lit?"#fff4e4":n.color}>{short(n.title,hub?22:30)}</text>}
          {hub&&<text y={radius+27} textAnchor="middle" fontSize="9" paintOrder="stroke" stroke="#10100f" strokeWidth="3" fill="#c1ad99">{n.subtitle}</text>}
        </g>;
      })}
    </svg>
    {(hovered||selected)&&<div className="mp-iv-spatial-readout" aria-live="polite"><span>{hovered?"NODE PREVIEW":"SELECTED RECORD"}</span><strong>{hovered?.title??selected?.title}</strong><small>{hovered?.subtitle??(relatedCount+" other matching records from this saved source")}</small></div>}
    <div className="mp-iv-spatial-guide"><Mouse size={13}/> Wheel / pinch to zoom · Drag to orbit · Shift + drag to pan</div>
    <div className="mp-iv-canvas-legend"><span><i/> Exact source link</span><span><i className="mp-iv-dashed"/> Layer membership</span><span>◇ Source · △ Review prompt · Layout only</span></div>
  </div>;
}

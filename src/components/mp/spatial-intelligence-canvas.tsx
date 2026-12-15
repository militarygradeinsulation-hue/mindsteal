import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Minus, Plus, RotateCcw } from "lucide-react";
import { buildSpatialScene, DEFAULT_CAMERA, normalizeCamera, projectPoint, isTrailEdge, type Camera } from "@/lib/mindprint/spatial-investigation";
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
  const drag=useRef<{id:number;x:number;y:number;moved:boolean}|null>(null);
  const suppressClick=useRef(false);
  const scene=useMemo(()=>buildSpatialScene(records,filter,page,selectedId,trailIds),[records,filter,page,selectedId,trailIds]);
  useEffect(()=>{const el=box.current;if(!el)return;const measure=()=>{const b=el.getBoundingClientRect();if(b.width&&b.height)setSize({width:Math.round(b.width),height:Math.round(b.height)});};measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[]);
  useEffect(()=>{setCamera(DEFAULT_CAMERA);},[fitToken]);
  const move=(yaw:number,pitch:number,zoom=0)=>setCamera(c=>normalizeCamera({yaw:c.yaw+yaw,pitch:c.pitch+pitch,zoom:c.zoom+zoom}));
  const points=useMemo(()=>new Map(scene.nodes.map(n=>[n.id,projectPoint(n.point,camera,size.width,size.height)])),[scene,camera,size]);
  const ordered=useMemo(()=>[...scene.nodes].sort((a,b)=>points.get(a.id)!.depth-points.get(b.id)!.depth),[scene,points]);
  const connected=useMemo(()=>new Set(scene.edges.filter(e=>e.kind==="capture"&&(e.a===selectedId||e.b===selectedId)).flatMap(e=>[e.a,e.b])),[scene,selectedId]);
  function pointerDown(e:ReactPointerEvent<SVGSVGElement>){
    if(e.button!==0||!e.isPrimary)return;
    suppressClick.current=false;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }
  function pointerMove(e:ReactPointerEvent<SVGSVGElement>){
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.moved&&Math.hypot(dx,dy)<4)return;
    d.moved=true;suppressClick.current=true;d.x=e.clientX;d.y=e.clientY;
    if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);
    move(dx*.008,dy*.008);
  }
  function pointerEnd(e:ReactPointerEvent<SVGSVGElement>){
    if(drag.current?.id!==e.pointerId)return;
    drag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  }
  return <div ref={box} className="mp-iv-canvas mp-iv-spatial" data-testid="spatial-intelligence-canvas">
    <div className="mp-iv-canvas-label"><span className="mp-iv-dot"/> SPATIAL EXPLORATION<small>{scene.recordCount} of {scene.availableCount} matching records</small></div>
    <div className="mp-iv-zoom mp-iv-spatial-controls" role="group" aria-label="Spatial camera controls">
      <button type="button" aria-label="Rotate left" onClick={()=>move(-.25,0)}><ArrowLeft size={16}/></button>
      <button type="button" aria-label="Rotate right" onClick={()=>move(.25,0)}><ArrowRight size={16}/></button>
      <button type="button" aria-label="Tilt up" onClick={()=>move(0,-.18)}><ArrowUp size={16}/></button>
      <button type="button" aria-label="Tilt down" onClick={()=>move(0,.18)}><ArrowDown size={16}/></button>
      <button type="button" aria-label="Spatial zoom in" onClick={()=>move(0,0,.2)}><Plus size={16}/></button>
      <button type="button" aria-label="Spatial zoom out" onClick={()=>move(0,0,-.2)}><Minus size={16}/></button>
      <button type="button" aria-label="Reset spatial camera" onClick={()=>setCamera(DEFAULT_CAMERA)}><RotateCcw size={15}/></button>
    </div>
    <svg width="100%" height="100%" viewBox={"0 0 "+size.width+" "+size.height} className="mp-iv-svg" role="group" aria-label="Rotatable three-dimensional professional evidence graph" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}>
      {[1,1.6,2.2].map(r=>{
        const ring=Array.from({length:65},(_,i)=>{const a=i*Math.PI/32;return projectPoint({x:Math.cos(a)*r,y:-.92,z:Math.sin(a)*r},camera,size.width,size.height);});
        return <polyline key={r} points={ring.map(p=>p.x+","+p.y).join(" ")} stroke="#946a49" strokeOpacity=".18" fill="none" strokeDasharray="3 6"/>;
      })}
      {scene.edges.map((e,i)=>{
        const a=points.get(e.a)!,b=points.get(e.b)!;
        const trail=isTrailEdge(e,trailIds),active=e.kind==="capture"&&(e.a===selectedId||e.b===selectedId);
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={trail?"#fff3d6":e.kind==="capture"?"#f7a76a":"#83674e"} strokeWidth={trail?3:active?2:1} strokeOpacity={trail?1:active?0.95:e.kind==="capture"?0.54:0.22} strokeDasharray={e.kind==="membership"?"3 4":undefined}/>;
      })}
      {ordered.map(n=>{
        const p=points.get(n.id)!,hub=n.kind==="layer",active=selectedId===n.recordId&&n.kind==="record",traced=trailIds.includes(n.id),lit=active||traced||connected.has(n.id);
        const radius=(hub?10:lit?7:4.5)*Math.max(.8,Math.min(1.45,p.perspective));
        const label=hub||lit;
        const activate=()=>n.kind==="layer"?onLayer(n.layer):onRecord(n.recordId!);
        return <g key={n.id} role="button" tabIndex={0} aria-label={n.title+", "+n.subtitle} aria-pressed={n.kind==="record"?active:undefined} className="mp-iv-node" transform={"translate("+p.x+" "+p.y+")"} onClick={()=>{if(!suppressClick.current)activate();suppressClick.current=false;}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}}}>
          <title>{n.title} — {n.subtitle}</title>
          <circle r={radius+8} fill="transparent"/>
          {(hub||lit)&&<circle r={radius+4} fill="none" stroke={traced?"#fff3d6":n.color} strokeOpacity=".6" strokeWidth={lit?1.5:1}/>}
          <circle r={radius} fill={traced?"#fff3d6":n.color} fillOpacity={hub||lit?1:.76} stroke="#181512" strokeWidth="1.2"/>
          {label&&<text y={radius+15} textAnchor="middle" fontSize={hub?11:10} fontWeight={hub?650:500} paintOrder="stroke" stroke="#10100f" strokeWidth="3" fill={lit?"#fff4e4":n.color}>{short(n.title,hub?20:28)}</text>}
        </g>;
      })}
    </svg>
    <div className="mp-iv-spatial-guide"><Crosshair size={13}/> Drag to orbit · Select a node or use the inspector · Full record pages in 2D</div>
    <div className="mp-iv-canvas-legend"><span><i/> Exact saved-source link</span><span><i className="mp-iv-dashed"/> Layer membership</span><span>Spatial position is layout only.</span></div>
  </div>;
}

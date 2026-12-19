import { SpatialCore } from "./spatial-core";
import { arrange, blend, type Arrangement } from "@/lib/mindprint/scene-layout";
import type { Point3 } from "@/lib/mindprint/spatial-investigation";
import { useId, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Expand, Shrink, Minus, Plus, RotateCcw } from "lucide-react";
import { timeLayout, buildSpatialScene, DEFAULT_CAMERA, normalizeCamera, projectPoint, isTrailEdge, type Camera } from "@/lib/mindprint/spatial-investigation";
import type { LayerId, SceneFilter, SceneRecord } from "@/lib/mindprint/intelligence-view";
import { anchoredOffset, pinchTransform, type ScreenPoint } from "@/lib/mindprint/scene-interactions";

export type SpatialMemory={camera:Camera;pan:ScreenPoint;mode:Arrangement;spread:number;fitToken:number};
const initialNavigation=(fitToken:number):SpatialMemory=>({camera:DEFAULT_CAMERA,pan:{x:0,y:0},mode:"Orbit",spread:1,fitToken});
type Props={
  navigationMemory?:{current:SpatialMemory|null};
  allRecords:SceneRecord[];records:SceneRecord[];filter:SceneFilter;page:number;selectedId:string|null;fitToken:number;trailIds:readonly string[];
  onLayer:(id:LayerId)=>void;onRecord:(id:string)=>void;
};
const short=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s;

export function SpatialIntelligenceCanvas({allRecords,records,filter,page,selectedId,fitToken,trailIds,onLayer,onRecord,navigationMemory}:Props){
  const box=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState({width:760,height:460});
  const [navigation,setNavigation]=useState<SpatialMemory>(()=>navigationMemory?.current?.fitToken===fitToken?navigationMemory.current:initialNavigation(fitToken));
  const {camera,pan,mode,spread}=navigation;
  const setCamera=(update:Camera|((c:Camera)=>Camera))=>setNavigation(n=>({...n,camera:typeof update==="function"?update(n.camera):update}));
  const setPan=(update:ScreenPoint|((p:ScreenPoint)=>ScreenPoint))=>setNavigation(n=>({...n,pan:typeof update==="function"?update(n.pan):update}));
  const setSpread=(value:number)=>setNavigation(n=>({...n,spread:value}));
  const [panMode,setPanMode]=useState(false);
  useEffect(()=>{if(navigationMemory)navigationMemory.current=navigation},[navigation,navigationMemory]);
  const [expanded,setExpanded]=useState(false);
  const touches=useRef(new Map<number,{x:number;y:number}>());
  useEffect(()=>{
    const svg=box.current?.querySelector("svg.mp-iv-svg");
    if(!(svg instanceof SVGSVGElement))return;
    let frame=0,delta=0,anchor={x:0,y:0};
    const wheel=(event:WheelEvent)=>{
      if(!event.deltaY)return;
      setRunning(false);
      event.preventDefault();
      const unit=event.deltaMode===1?16:event.deltaMode===2?300:1;
      delta+=event.deltaY*unit;
      const b=svg.getBoundingClientRect();anchor={x:event.clientX-b.left,y:event.clientY-b.top};
      if(!frame)frame=requestAnimationFrame(()=>{
        const factor=Math.exp(-Math.max(-240,Math.min(240,delta))*.0017);
        const b=svg.getBoundingClientRect();
        zoomAt(factor,anchor,{x:b.width/2,y:b.height/2});frame=0;delta=0;
      });
    };
    svg.addEventListener("wheel",wheel,{passive:false});
    return ()=>{svg.removeEventListener("wheel",wheel);cancelAnimationFrame(frame)};
  },[]);
  const drag=useRef<{id:number;x:number;y:number;moved:boolean}|null>(null);
  const suppressClick=useRef(false);
  const gradient=useId().replace(/[^a-z0-9]/gi,"");
  const chronological=mode==="By year";
  const [running,setRunning]=useState(false);
  const [motion,setMotion]=useState(true);
  useEffect(()=>{
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const apply=()=>{setMotion(!media.matches);if(media.matches)setRunning(false)};
    apply();media.addEventListener("change",apply);return()=>media.removeEventListener("change",apply)
  },[]);
  useEffect(()=>{
    if(!running||!motion)return;
    let frame=0,previous=performance.now();
    const tick=(now:number)=>{
      const elapsed=now-previous;
      if(elapsed>=33){previous=now;setCamera(c=>normalizeCamera({...c,yaw:c.yaw+Math.min(60,elapsed)*.00019}))}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[running,motion]);
  const [hover,setHover]=useState<string|null>(null);
  // Source only: keep the selected record's own capture and its records in view.
  const [sourceOnly,setSourceOnly]=useState(false);
  const canIsolate=!!records.find(r=>r.id===selectedId)?.sourceKey;
  useEffect(()=>{if(!canIsolate)setSourceOnly(false)},[canIsolate]);
  const base=useMemo(()=>buildSpatialScene(records,filter,page,selectedId,trailIds,true,sourceOnly),[records,filter,page,selectedId,trailIds,sourceOnly]);
  const timeline=useMemo(()=>chronological?timeLayout(base,allRecords):null,[base,chronological,allRecords]);
  const layout=useMemo(()=>timeline?.layout??arrange(base,allRecords,mode,spread),[base,allRecords,mode,spread,timeline]);
  const previous=useRef(new Map<string,Point3>());
  const [morph,setMorph]=useState(1);
  const lastMode=useRef(mode);
  useEffect(()=>{
    if(lastMode.current===mode)return;
    lastMode.current=mode;
    if(!motion){setMorph(1);return}
    const start=performance.now();let frame=0;
    const tick=(now:number)=>{const value=Math.min(1,Math.max(0,(now-start)/550));setMorph(value);if(value<1)frame=requestAnimationFrame(tick)};
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)
  },[mode,motion]);
  const scene=useMemo(()=>morph===1?layout:{...layout,nodes:layout.nodes.map(n=>({...n,point:blend(previous.current.get(n.id)??n.point,n.point,morph)}))},[layout,morph]);
  const hubs=scene.nodes.filter(n=>n.kind==="layer");
  const showCore=mode==="Orbit"&&hubs.length>1&&scene.recordCount>0;
  const choose=(next:Arrangement)=>{
    if(next===mode)return;
    previous.current=new Map(scene.nodes.map(n=>[n.id,n.point]));setMorph(motion?0:1);
    setNavigation(n=>({...n,mode:next,pan:{x:0,y:0}}));setRunning(false)
  };
  const detail=records.find(r=>r.id===(hover??(expanded?selectedId:null)));
  const viewCamera=useMemo(()=>mode==="Orbit"?{...camera,zoom:camera.zoom*Math.min(1.16,Math.max(.68,1.22-144/size.height))}:{...camera,zoom:camera.zoom*(chronological?.77:.84)},[camera,mode,chronological,size.height]);
  useEffect(()=>{const el=box.current;if(!el)return;const measure=()=>{const b=el.getBoundingClientRect();if(b.width&&b.height)setSize({width:Math.round(b.width),height:Math.round(b.height)});};measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[]);
  useEffect(()=>{setNavigation(n=>n.fitToken===fitToken?n:{...initialNavigation(fitToken),mode:n.mode});setRunning(false);setSourceOnly(false);},[fitToken]);
  useEffect(()=>{setRunning(false)},[selectedId,filter.focus]);
  const move=(yaw:number,pitch:number,zoom=0)=>{setRunning(false);setCamera(c=>normalizeCamera({yaw:c.yaw+yaw,pitch:c.pitch+pitch,zoom:c.zoom+zoom}));};
  function zoomAt(factor:number,anchor:ScreenPoint,center:ScreenPoint,translation:ScreenPoint={x:0,y:0}){
    setNavigation(n=>{
      const next=normalizeCamera({...n.camera,zoom:n.camera.zoom*factor});
      const inset=n.mode==="By year"&&center.x*2<490?24:0;
      const p=anchoredOffset(n.pan,anchor,{x:center.x+inset,y:center.y},next.zoom/n.camera.zoom);
      return {...n,camera:next,pan:{x:p.x+translation.x,y:p.y+translation.y}};
    });
  }
  const resetCamera=()=>{setRunning(false);setNavigation(n=>({...n,camera:DEFAULT_CAMERA,pan:{x:0,y:0},spread:1}));};
  const aspect=mode==="Orbit"?Math.min(1.66,Math.max(1,size.width/size.height*.88)):1;
  const points=useMemo(()=>new Map(scene.nodes.map(n=>{
    const p=projectPoint(n.point,viewCamera,size.width,size.height);
    return [n.id,{...p,x:size.width/2+(p.x-size.width/2)*aspect}];
  })),[scene,viewCamera,size,aspect]);
  const inset=timeline&&size.width<490?24:0;
  const offset="translate("+(pan.x+inset)+" "+pan.y+")";
  function centerSelection(){
    const point=selectedId?points.get(selectedId):null;
    if(!point)return;
    setRunning(false);
    setPan({x:size.width/2-point.x-inset,y:size.height/2-point.y});
  }
  const ordered=useMemo(()=>[...scene.nodes].sort((a,b)=>points.get(a.id)!.depth-points.get(b.id)!.depth),[scene,points]);
  const connected=useMemo(()=>new Set(scene.edges.filter(e=>e.kind==="capture"&&(e.a===selectedId||e.b===selectedId)).flatMap(e=>[e.a,e.b])),[scene,selectedId]);
  // Reserve label areas in priority order so distant records cannot obscure a selection.
  const labels=useMemo(()=>{
    const slots:{x:number;y:number;w:number}[]=[];
    const result=new Map<string,number>();
    const rank=(n:typeof ordered[number])=>n.id===selectedId?0:trailIds.includes(n.id)?1:n.kind==="layer"?2:connected.has(n.id)?3:4;
    for(const n of [...ordered].sort((a,b)=>rank(a)-rank(b))){
      if(mode!=="Orbit"&&n.kind==="layer")continue;
      if(rank(n)===4&&camera.zoom<=1.55)continue;
      const p=points.get(n.id)!,w=Math.min(n.title.length,n.kind==="layer"?20:28)*3.3+5;
      for(const dy of [29,-22,44,-36,59,-50]){
        const y=p.y+dy;
        if(showCore&&Math.hypot(Math.max(0,Math.abs(p.x-size.width/2)-w),y-size.height/2)<Math.min(size.width,size.height)*.102*viewCamera.zoom)continue;
        const sx=p.x+pan.x+inset,sy=y+pan.y;
        if(sx-w<8||sx+w>size.width-8||sy<62||sy>size.height-90)continue;
        if(slots.some(s=>Math.abs(y-s.y)<15&&Math.abs(p.x-s.x)<s.w+w))continue;
        if(ordered.some(other=>{const q=points.get(other.id)!;return Math.abs(y-4-q.y)<(other.kind==="layer"?15:9)&&Math.abs(p.x-q.x)<w+5}))continue;
        result.set(n.id,dy);slots.push({x:p.x,y,w});break;
      }
    }
    return result;
  },[points,ordered,selectedId,connected,trailIds,camera.zoom,mode,size,showCore,viewCamera,pan,inset]);
  function pointerDown(e:ReactPointerEvent<SVGSVGElement>){
    setRunning(false);
    if(e.pointerType==="touch"){
      touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.current.size>1){drag.current=null;suppressClick.current=true;e.currentTarget.setPointerCapture(e.pointerId);return;}
    }
    if(e.button!==0||!e.isPrimary)return;
    suppressClick.current=false;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }
  function pointerMove(e:ReactPointerEvent<SVGSVGElement>){
    const fingers=touches.current;
    if(fingers.has(e.pointerId)){
      const before=fingers.get(e.pointerId)!,after={x:e.clientX,y:e.clientY};
      const other=[...fingers.entries()].find(([id])=>id!==e.pointerId)?.[1];
      fingers.set(e.pointerId,after);
      if(other){const t=pinchTransform(before,after,other),b=e.currentTarget.getBoundingClientRect();
        if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);
        suppressClick.current=true;zoomAt(t.ratio,{x:t.anchor.x-b.left,y:t.anchor.y-b.top},{x:b.width/2,y:b.height/2},t.translation);return;}
    }
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.moved&&Math.hypot(dx,dy)<4)return;
    d.moved=true;suppressClick.current=true;d.x=e.clientX;d.y=e.clientY;
    if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);
    if(panMode||e.shiftKey)setPan(p=>({x:p.x+dx,y:p.y+dy}));else move(dx*.008,dy*.008);
  }
  function pointerEnd(e:ReactPointerEvent<SVGSVGElement>){
    touches.current.delete(e.pointerId);
    if(drag.current?.id===e.pointerId)drag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  }
  function keyboard(e:React.KeyboardEvent<SVGSVGElement>){
    if(e.target!==e.currentTarget)return;
    const step=32,arrows:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const a=arrows[e.key];
    if(a){e.preventDefault();if(panMode||e.shiftKey)setPan(p=>({x:p.x+a[0]*step,y:p.y+a[1]*step}));else move(a[0]*.2,a[1]*.15);}
    else if(e.key==="+"||e.key==="="||e.key==="-"){e.preventDefault();setRunning(false);zoomAt(e.key==="-"?.85:1.18,{x:size.width/2,y:size.height/2},{x:size.width/2,y:size.height/2});}
    else if(e.key==="Home"){e.preventDefault();resetCamera();}
  }
  return <div ref={box} data-motion={motion?"on":"off"} className={"mp-iv-canvas mp-iv-spatial"+(expanded?" mp-iv-wide":"")} data-testid="spatial-intelligence-canvas">
    <div className="mp-layout-switch" role="group" aria-label="Spatial layout">
      {(["Orbit","Layers","By year"] as const).map(item=><button type="button" key={item} aria-pressed={mode===item} onClick={()=>choose(item)}>{item}</button>)}
    </div>
    <div className="mp-space-options">
      {mode!=="By year"&&<label>Spread<input aria-label="Layer spread" type="range" min=".7" max="1.45" step=".05" value={spread} onChange={e=>setSpread(Number(e.target.value))}/></label>}
      <button type="button" aria-pressed={running} onClick={()=>{if(!motion)setMotion(true);setRunning(!running)}}>{running?"Stop orbit":"Auto orbit"}</button>
      <button type="button" aria-pressed={panMode} onClick={()=>{setRunning(false);setPanMode(v=>!v)}} title="Drag to move the scene instead of rotating">Pan</button>
      <button type="button" disabled={!canIsolate} aria-pressed={sourceOnly} onClick={()=>{setRunning(false);setSourceOnly(v=>!v)}} title="Show only records from the selected record's source">Source only</button>
      <button type="button" title="Toggle animation" aria-pressed={motion} onClick={()=>{setRunning(false);setMorph(1);setMotion(!motion)}}>Motion</button>
    </div>
    <div className="mp-iv-zoom mp-iv-spatial-controls" role="group" aria-label="Spatial camera controls">
      <button type="button" aria-label="Rotate left" onClick={()=>move(-.25,0)}><ArrowLeft size={16}/></button>
      <button type="button" aria-label="Rotate right" onClick={()=>move(.25,0)}><ArrowRight size={16}/></button>
      <button type="button" aria-label="Tilt up" onClick={()=>move(0,-.18)}><ArrowUp size={16}/></button>
      <button type="button" aria-label="Tilt down" onClick={()=>move(0,.18)}><ArrowDown size={16}/></button>
      <button type="button" aria-label="Spatial zoom in" onClick={()=>move(0,0,.2)}><Plus size={16}/></button>
      <button type="button" aria-label="Spatial zoom out" onClick={()=>move(0,0,-.2)}><Minus size={16}/></button>
      <button type="button" aria-label="Reset spatial camera" onClick={resetCamera}><RotateCcw size={15}/></button>
      <span aria-label="Spatial zoom level">{Math.round(camera.zoom*100)}%</span>
      <button type="button" title="Center selection" aria-label="Center selection" disabled={!selectedId} onClick={centerSelection}><Crosshair size={15}/></button>
      <button type="button" title="Expand graph" aria-label="Expand graph" aria-pressed={expanded} onClick={()=>{setExpanded(!expanded);setRunning(false)}}>{expanded?<Shrink size={15}/>:<Expand size={15}/>}</button>
    </div>
    <svg width="100%" height="100%" viewBox={"0 0 "+size.width+" "+size.height} className="mp-iv-svg" role="group" tabIndex={0} aria-label="Rotatable three-dimensional professional evidence graph" onKeyDown={keyboard} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={e=>{touches.current.delete(e.pointerId);if(drag.current?.id===e.pointerId)drag.current=null}} onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId))pointerEnd(e)}}>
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
          {(i%spacing===0||lane.year===null)&&<text x={a.x} y={a.y-8} fill="#b5dffc" fontSize="10" textAnchor="middle">{lane.year??"Context"}</text>}</g>
      })}
      {mode==="Layers"&&hubs.map(h=>{
        const corners=[[-1.5,-.52],[1.56,-.52],[1.56,.52],[-1.5,.52]].map(([x,z])=>projectPoint({x,y:h.point.y,z},viewCamera,size.width,size.height))
        return <polygon key={h.id} pointerEvents="none" points={corners.map(c=>c.x+","+c.y).join(" ")} fill={h.color} fillOpacity=".07" stroke={h.color} strokeOpacity=".38"/>
      })}
      {showCore&&<>
        {[.74,1.08,1.38].map((radius,i)=>{
          const ring=Array.from({length:81},(_,j)=>{const a=j*Math.PI/40;return projectPoint({x:Math.sin(a)*radius*spread,y:Math.cos(a)*radius*spread,z:Math.cos(3*a)*.29*spread},viewCamera,size.width,size.height)});
          return <polyline key={i} points={ring.map(p=>(size.width/2+(p.x-size.width/2)*aspect)+","+p.y).join(" ")} fill="none" stroke={i===1?"#85c8ff":"#edb186"} strokeOpacity={i===1?.29:.19} strokeDasharray={i===1?"2 5":"1 4"}/>
        })}

      </>}
      {scene.edges.map((e,i)=>{
        const a=points.get(e.a)!,b=points.get(e.b)!;
        const trail=isTrailEdge(e,trailIds),active=(e.a===selectedId||e.b===selectedId||e.a===hover||e.b===hover);
        const color=scene.nodes.find(n=>n.id===e.b)?.color??"#d3edff";
        const strength=trail?1:active?.99:e.kind==="capture"?.6:.4;
        const bend=e.kind==="capture"?.12:.04;
        const path="M"+a.x+" "+a.y+" Q"+((a.x+b.x)/2+(a.y-b.y)*bend)+" "+((a.y+b.y)/2+(b.x-a.x)*bend)+" "+b.x+" "+b.y;
        return <g key={i} fill="none" pointerEvents="none">
          {(trail||active)&&<path d={path} stroke={color} strokeWidth="8" opacity=".17"/>}
          <path d={path} stroke={trail?"#fff8df":e.kind==="capture"?"#ffd3a4":color} opacity={selectedId&&!trail&&!active?strength*.54:strength} strokeWidth={active||trail?2:1.1} strokeDasharray={e.kind==="membership"?"2 4":undefined}/>
          {motion&&(trail||active)&&<circle r={trail?3.8:2.7} fill="#f8ffff" style={{filter:"drop-shadow(0 0 4px "+color+")"}}>
            <animateMotion path={path} dur={1.6+(i%6)*.19+"s"} begin={-(i%7)*.31+"s"} repeatCount="indefinite"/>
          </circle>}
          {motion&&e.kind==="capture"&&(trail||active)&&<path d={path} pathLength={100} stroke={trail?"#fff3c9":"#ffcd9b"} strokeWidth={active?3:1.9} strokeLinecap="round" strokeDasharray="4 96" className="mp-spark" style={{animationDelay:-(i%10)*.37+"s"}}/>}
        </g>;
      })}
      {showCore&&<SpatialCore camera={viewCamera} width={size.width} height={size.height} count={base.availableCount} id={gradient}/>}
      {ordered.map(n=>{
        const p=points.get(n.id)!,hub=n.kind==="layer",active=selectedId===n.recordId&&n.kind==="record",traced=trailIds.includes(n.id),lit=active||traced||connected.has(n.id);
        const radius=(hub?(mode!=="Orbit"?6:12):lit?8:5.5)*Math.max(.8,Math.min(1.45,p.perspective));
        const label=mode!=="Orbit"&&hub?undefined:labels.get(n.id);
        const activate=()=>{setRunning(false);setHover(null);if(n.kind==="layer")onLayer(n.layer);else {onRecord(n.recordId!);}};
        return <g key={n.id} data-node-id={n.id} role="button" tabIndex={0} aria-label={n.title+", "+n.subtitle} aria-pressed={n.kind==="record"?active:undefined} className="mp-iv-node" onPointerEnter={()=>setHover(n.recordId??null)} onPointerLeave={()=>setHover(null)} onFocus={()=>setHover(n.recordId??null)} onBlur={()=>setHover(null)} transform={"translate("+p.x+" "+p.y+")"} onClick={()=>{if(!suppressClick.current)activate();suppressClick.current=false;}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}}}>
          <title>{n.title} — {n.subtitle}</title>
          {hub&&<circle r={radius*2.8} fill={n.color} opacity=".07" pointerEvents="none"/>}
          {hub&&<circle r={radius+7} fill="none" stroke={n.color} strokeWidth="1.5" strokeDasharray="1 5" opacity=".65" className="mp-spin"/>}
          <circle r={radius*2.2} fill={n.color} opacity={lit?.22:.08} pointerEvents="none"/>
          {traced&&<circle r={radius+13} fill="none" stroke="#ffc387" strokeWidth="1.5" strokeDasharray="9 5" className="mp-spin"/>}
          {motion&&(active||hover===n.recordId&&!!n.recordId)&&<circle fill="none" stroke={n.color} strokeWidth="2" pointerEvents="none">
            <animate attributeName="r" values={radius+4+";"+(radius+23)} dur="1.9s" repeatCount="indefinite"/>
            <animate attributeName="opacity" values=".84;0" dur="1.9s" repeatCount="indefinite"/>
          </circle>}
          {active&&<circle r={radius+10} fill="none" stroke={n.color} strokeDasharray="4 4"/>}
          <circle r={hub?radius+5:Math.max(11,radius+5)} fill="transparent"/>
          {(hub||lit)&&<circle r={radius+4} fill="none" stroke={traced?"#fff3d6":n.color} strokeOpacity=".6" strokeWidth={lit?1.5:1}/>}
          {!hub&&n.layer==="sources"?<rect data-node-shape="source" x={-radius*.78} y={-radius*.78} width={radius*1.56} height={radius*1.56} rx="1.5" transform="rotate(45)" fill={traced?"#fff3d6":"url(#"+gradient+n.color.slice(1)+")"} stroke="#181512" strokeWidth="1.2"/>:!hub&&n.layer==="review"?<path data-node-shape="review" d={"M0 "+(-radius)+" L"+radius+" "+radius+" L"+(-radius)+" "+radius+" Z"} fill={"url(#"+gradient+n.color.slice(1)+")"} stroke="#181512" strokeWidth="1.2"/>:<circle r={radius} fill={traced?"#fff3d6":"url(#"+gradient+n.color.slice(1)+")"} fillOpacity={hub||lit?1:.76} stroke="#181512" strokeWidth="1.2"/>}
          {hub&&mode==="Orbit"&&<text y="3.8" fontSize="10.5" fontWeight="750" textAnchor="middle" fill="#08111e">{records.filter(r=>r.layer===n.layer).length}</text>}
          {mode!=="Orbit"&&hub&&<text x={mode==="Layers"?9:-9} y={3} textAnchor={mode==="Layers"?"start":"end"} fontSize={size.width<490?9:11} paintOrder="stroke" stroke="#080c11" strokeWidth="3" fill={n.color}>{size.width<490?({communication:"Comms",decisions:"Decisions",affiliations:"Groups"} as Partial<Record<LayerId,string>>)[n.layer]??n.title:n.title}</text>}
          {label&&<text pointerEvents="auto" y={label} textAnchor="middle" fontSize={lit?14:12} fontWeight={hub?650:500} paintOrder="stroke" stroke="#10100f" strokeWidth="3" fill={lit?"#fff4e4":n.color}>{short(n.title,hub?20:28)}</text>}
        </g>;
      })}
      </g>
    </svg>
    {detail&&<div className="mp-point-preview"><strong>{detail.title}</strong><div>{detail.sourceName}{detail.year&&" · "+detail.year}</div>{short(detail.detail,155)}</div>}
    <div className="mp-iv-canvas-legend"><span><i/> Source link</span><span><i className="mp-iv-dashed"/> Layer</span><span>{scene.recordCount} of {scene.availableCount} {sourceOnly?"same-source ":""}records · {timeline?"Record years":panMode?"Drag to pan · Scroll to zoom":"Drag to orbit · Shift + drag to pan · Scroll to zoom"}</span></div>
  </div>;
}

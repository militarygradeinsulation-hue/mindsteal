import {useEffect,useMemo,useRef,useState,type CSSProperties,type Dispatch,type SetStateAction,type ReactNode} from "react";
import {brainShell,snapToBrain,curveBetween,seededRandom,brainSdf,type Point} from "@/lib/mindprint/mockup-spatial-geometry";
import {Focus,Minus,Plus,RotateCcw} from "lucide-react";
import {anchoredOffset,pinchTransform,separatedMarkers} from "@/lib/mindprint/scene-interactions";
import {zone as zoneInfo,type ZoneId} from "@/lib/mindprint/brain-zones";
import "./evidence-brain.css";

/** zones: functional zones this record lights, strongest first, each with the word or record type that put it there. */
export type VisualNode={id:string;title:string;category:string;color:string;weight:number;point:Point;core?:boolean;zones?:{id:ZoneId;why:string}[]};
export type VisualEdge={a:string;b:string;kind:string;dashed?:boolean};
export type BrainPose={yaw:number;pitch:number;zoom:number;x:number;y:number};
type Pose=BrainPose;
export const INITIAL_BRAIN_POSE:Pose={yaw:-.42,pitch:.16,zoom:1,x:0,y:0};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
type Props={nodes:VisualNode[];edges:VisualEdge[];selectedId?:string;onSelect:(id:string)=>void;rotate?:boolean;onStop?:()=>void;reset?:number;density?:boolean;trail?:boolean;style?:"cyan"|"white"|"light";onFocusBranch?:(id:string)=>void;viewPose?:Pose;onPose?:Dispatch<SetStateAction<Pose>>;detail?:ReactNode};
type Mode="Surface"|"X-ray"|"Paths"|"Sources";

export function projectEvidencePoint(p:Point,c:Pose,w:number,h:number){
  const cy=Math.cos(c.yaw),sy=Math.sin(c.yaw),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch);
  const x=p.x*cy+p.z*sy,z=-p.x*sy+p.z*cy,y=p.y*cp-z*sp,depth=p.y*sp+z*cp;
  const perspective=4.2/Math.max(1,4.2-depth),scale=Math.min(w,h*1.45)*.37*c.zoom*perspective;
  return {x:w*.5+c.x+x*scale,y:h*.51+c.y-y*scale,depth,perspective};
}
export function zoomBrainAt(c:Pose,factor:number,x:number,y:number,w:number,h:number):Pose{
  const zoom=clamp(c.zoom*factor,.55,5),r=zoom/c.zoom;
  return {...c,zoom,...anchoredOffset(c,{x,y},{x:w*.5,y:h*.51},r)};
}
const colors=["#36dcff","#e8fbff","#4be3a0","#b9a2ff","#ffb300"];
export function EvidenceBrain({nodes,edges,selectedId,onSelect,rotate=false,onStop,reset=0,density=false,trail=false,style="cyan",onFocusBranch,viewPose,onPose,detail}:Props){
  const container=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const [size,setSize]=useState({w:720,h:520});
  const [localPose,setLocalPose]=useState(INITIAL_BRAIN_POSE);
  const pose=viewPose??localPose,setPose=onPose??setLocalPose;
  const stopRef=useRef(onStop);stopRef.current=onStop;
  const poseSetter=useRef(setPose);poseSetter.current=setPose;
  const priorReset=useRef(reset);
  const [mode,setMode]=useState<Mode>("Surface");
  const [constellation,setConstellation]=useState(false);
  const [slice,setSlice]=useState(100);
  const [onlyLinks,setOnlyLinks]=useState(false);
  const [pan,setPan]=useState(false);
  const [query,setQuery]=useState("");
  const [directoryPage,setDirectoryPage]=useState(0);
  useEffect(()=>{if(!selectedId)setOnlyLinks(false)},[selectedId]);
  const fingers=useRef(new Map<number,{x:number;y:number}>());
  const dragging=useRef(false),moved=useRef(false);
  const shell=useMemo(()=>brainShell(),[]);
  // Select a bounded visual neighbourhood. The existing index remains the full collection.
  const linked=useMemo(()=>new Set(edges.flatMap(e=>e.a===selectedId?[e.b]:e.b===selectedId?[e.a]:[])),[edges,selectedId]);
  const visible=useMemo(()=>{
    const order=(n:VisualNode)=>n.id===selectedId?0:linked.has(n.id)?1:n.core?2:3;
    return [...nodes].filter(n=>!onlyLinks||n.id===selectedId||linked.has(n.id)).sort((a,b)=>order(a)-order(b)).slice(0,64);
  },[nodes,linked,selectedId,onlyLinks]);
  // Stable positions do not depend on selected node or a filtered list order.
  const positions=useMemo(()=>new Map(visible.map(n=>[n.id,n.core?{x:0,y:.02,z:.05}:snapToBrain(n.point.x,n.point.y,n.point.z<0?-1:1)])),[visible]);
  const {w,h}=size;
  const projected=useMemo(()=>visible.map(n=>({...projectEvidencePoint(positions.get(n.id)!,pose,w,h),n})),[visible,positions,pose,w,h]);
  // The surface is a spatial overview, not a text index. Never stack hit targets.
  // Keep the selected node first, then its exact links; the directory preserves every record.
  const screen=useMemo(()=>separatedMarkers(projected,{width:w,height:h,top:76,bottom:32,side:22,distance:42,limit:w<480?8:16},q=>q.n.id===selectedId?0:linked.has(q.n.id)?1:q.n.core?2:3),[projected,w,h,selectedId,linked]);
  const shown=useMemo(()=>new Set(screen.map(q=>q.n.id)),[screen]);
  const paths=useMemo(()=>edges.filter(e=>shown.has(e.a)&&shown.has(e.b)&&positions.has(e.a)&&positions.has(e.b)).slice(0,120).map(e=>({...e,points:curveBetween(positions.get(e.a)!,positions.get(e.b)!)})),[edges,shown,positions]);
  const recordNumbers=useMemo(()=>new Map([...nodes].sort((a,b)=>a.id.localeCompare(b.id)).map((n,i)=>[n.id,i+1])),[nodes]);
  const directory=useMemo(()=>{
    const term=query.trim().toLowerCase();
    return nodes.filter(n=>(!onlyLinks||!selectedId||n.id===selectedId||linked.has(n.id))&&(!term||(n.title+" "+n.category+" "+(n.zones??[]).map(z=>zoneInfo(z.id).label+" "+z.why).join(" ")).toLowerCase().includes(term)));
  },[nodes,query,onlyLinks,selectedId,linked]);
  const directoryPages=Math.max(1,Math.ceil(directory.length/12)),safeDirectoryPage=Math.min(directoryPage,directoryPages-1);
  const decoration=useMemo(()=>{const r=seededRandom(7);return Array.from({length:760},()=>({a:r()*Math.PI*2,r:1.60+(r()+r()-1)*.13,h:(r()-.5)*.08,color:colors[Math.floor(r()*colors.length)]}));},[]);
  const activeNodes=useMemo(()=>visible.filter(n=>shown.has(n.id)&&(n.id===selectedId||linked.has(n.id))),[visible,shown,selectedId,linked]);
  const selectedZone=nodes.find(n=>n.id===selectedId);
  // The selected record lights every zone its words or record type name.
  const litZones=useMemo(()=>(selectedZone?.zones??[]).map(h=>({...h,info:zoneInfo(h.id),p:snapToBrain(zoneInfo(h.id).x,zoneInfo(h.id).y,zoneInfo(h.id).z)})),[selectedZone]);
  const densityValues=useMemo(()=>{
    if(!density&&mode!=="Sources")return null;
    const a=new Float32Array(shell.n);
    let max=0;
    for(let i=0;i<shell.n;i++){
      const k=i*3;
      for(const n of visible){const p=positions.get(n.id)!;const d=(p.x-shell.P[k])**2+(p.y-shell.P[k+1])**2+(p.z-shell.P[k+2])**2;a[i]+=Math.log1p(Math.max(0,n.weight))*Math.exp(-d/.065);}
      max=Math.max(max,a[i]);
    }
    if(max)for(let i=0;i<a.length;i++)a[i]/=max;
    return a;
  },[shell,positions,visible,density,mode]);
  useEffect(()=>{if(priorReset.current!==reset){priorReset.current=reset;poseSetter.current(INITIAL_BRAIN_POSE);setSlice(100);setOnlyLinks(false)}},[reset]);
  useEffect(()=>{
    const el=container.current;if(!el)return;
    const resize=()=>{if(el.clientWidth&&el.clientHeight)setSize(s=>s.w===el.clientWidth&&s.h===el.clientHeight?s:{w:el.clientWidth,h:el.clientHeight})};resize();
    const observer=new ResizeObserver(resize);observer.observe(el);
    const wheel=(e:WheelEvent)=>{if(!e.deltaY)return;e.preventDefault();e.stopPropagation();stopRef.current?.();
      const b=el.getBoundingClientRect(),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?b.height:1);
      poseSetter.current(c=>zoomBrainAt(c,Math.exp(-clamp(delta,-240,240)*.002),e.clientX-b.left,e.clientY-b.top,b.width,b.height));
    };
    el.addEventListener("wheel",wheel,{passive:false});
    return()=>{observer.disconnect();el.removeEventListener("wheel",wheel)};
  },[]);
  useEffect(()=>{
    if(!rotate||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const timer=window.setInterval(()=>{if(!document.hidden&&!dragging.current)poseSetter.current(p=>({...p,yaw:p.yaw+.012}))},80);
    return()=>clearInterval(timer);
  },[rotate]);
  useEffect(()=>{
    const cv=canvas.current,ctx=cv?.getContext("2d");if(!cv||!ctx)return;
    const dpr=Math.min(1.6,window.devicePixelRatio||1);
    if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.fillStyle="#020407";ctx.fillRect(0,0,w,h);
    const pr=(p:Point)=>projectEvidencePoint(p,pose,w,h);
    const line=(points:Point[],color:string,alpha:number,width:number,dash:number[]=[])=>{ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();points.forEach((p,i)=>{const q=pr(p);if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y)});ctx.stroke();ctx.setLineDash([])};
    const cy=Math.cos(pose.yaw),sy=Math.sin(pose.yaw),cp=Math.cos(pose.pitch),sp=Math.sin(pose.pitch);
    for(let ring=1;ring<=4;ring++)line(Array.from({length:81},(_,i)=>{const a=i*Math.PI/40;return{x:Math.cos(a)*ring*.56,y:-1.07,z:Math.sin(a)*ring*.56}}),"#36dcff",.13,.65);
    for(let i=0;i<12;i++){const a=i*Math.PI/6;line([{x:0,y:-1.07,z:0},{x:Math.cos(a)*2.24,y:-1.07,z:Math.sin(a)*2.24}],"#36dcff",.11,.65)}
    const drawRing=(front:boolean)=>{for(const d of decoration){const z=Math.sin(d.a)*d.r,y=d.h,q=pr({x:Math.cos(d.a)*d.r,y:y*Math.cos(.38)-z*Math.sin(.38)-.05,z:y*Math.sin(.38)+z*Math.cos(.38)});if((q.depth>0)!==front)continue;ctx.globalAlpha=front?.66:.19;ctx.fillStyle=d.color;ctx.fillRect(q.x,q.y,front?1.5:1,front?1.5:1)}};
    drawRing(false);
    const limit=-.12+1.05*(slice/100);
    const activation=[...activeNodes.map(n=>({p:positions.get(n.id)!,color:n.color})),...litZones.map(z=>({p:z.p,color:z.info.color}))];
    ctx.globalCompositeOperation="lighter";
    for(let i=0;i<shell.n;i+=(w<430?2:1)){
      const k=i*3,x=shell.P[k],y=shell.P[k+1],z=shell.P[k+2];if(z>limit)continue;
      const q=pr({x,y,z}),face=shell.N[k+1]*sp+(-shell.N[k]*sy+shell.N[k+2]*cy)*cp,ridge=shell.G[i]>.15,rim=(1-Math.abs(face))**3;
      let a=(.22+.78*Math.max(0,face))*(ridge?1:.30)+rim*.85;
      if(face<-.05)a=.08+rim*.5;
      if(mode==="X-ray")a=.12+.24*rim;
      if(mode==="Paths")a*=.18;
      const heat=densityValues?.[i]??0;
      ctx.globalAlpha=clamp(a*.91,.04,1);
      ctx.fillStyle=densityValues?(heat>.67?"#ffc45e":heat>.35?"#4be3a0":"#23658d"):style==="white"?"#edf7ff":style==="light"?"#c6e7f2":ridge||rim>.55?"#c2f8ff":"#178fbc";
      const r=clamp((ridge?1.7:1.1)*q.perspective*Math.sqrt(pose.zoom),.7,3.4);
      ctx.fillRect(q.x-r/2,q.y-r/2,r,r);
      if(selectedId&&activation.length){let strongest=0,tone="#ffc45e";for(const a of activation){const d=(a.p.x-x)**2+(a.p.y-y)**2+(a.p.z-z)**2;const v=Math.exp(-d/.035);if(v>strongest){strongest=v;tone=a.color;}}if(strongest>.08){ctx.globalAlpha=Math.min(.96,strongest)*Math.max(.25,face+.5);ctx.fillStyle=tone;ctx.fillRect(q.x-r,q.y-r,r*2,r*2);}}
    }
    ctx.globalCompositeOperation="source-over";
    for(const path of paths){
      const hot=path.a===selectedId||path.b===selectedId;
      if(hot)line(path.points,"#ffb300",.12,8);
      line(path.points,hot?"#ffc761":"#65ddfb",hot?.98:mode==="Paths"?.76:.3,hot?2.2:1,path.dashed?[4,5]:[]);
      if(hot){const q=pr(path.points[12]);ctx.fillStyle="#ffe9b1";ctx.globalAlpha=.94;ctx.beginPath();ctx.arc(q.x,q.y,2.6,0,Math.PI*2);ctx.fill()}
    }
    // Paths from the selected record to each zone it lights end on the lit area.
    const from=selectedId&&shown.has(selectedId)?positions.get(selectedId):undefined;
    if(from)for(const z of litZones){const q=pr(z.p);if(q.x<8||q.x>w-8||q.y<76||q.y>h-32||Math.hypot(z.p.x-from.x,z.p.y-from.y,z.p.z-from.z)<.08)continue;line(curveBetween(from,z.p),z.info.color,.9,1.6,[3,4]);ctx.globalAlpha=.95;ctx.fillStyle=z.info.color;ctx.beginPath();ctx.arc(q.x,q.y,3.2,0,Math.PI*2);ctx.fill()}
    // Decorative particles orbit only existing visible records; they are not additional evidence.
    if(constellation){
      for(const item of screen){
        const {x,y,n}=item, random=seededRandom([...n.id].reduce((sum,c)=>sum+c.charCodeAt(0),173));
        const selected=n.id===selectedId, radius=selected?21:13, dots=selected?36:22;
        const points=Array.from({length:dots},()=>{const a=random()*Math.PI*2,r=Math.sqrt(random())*radius;return {x:x+Math.cos(a)*r,y:y+Math.sin(a)*r*.75}});
        ctx.globalAlpha=selected?.62:.32;ctx.strokeStyle=n.color;ctx.lineWidth=.65;
        for(let i=0;i<points.length;i++){const a=points[i],b=points[(i*7+3)%points.length];ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
        ctx.globalAlpha=selected?.86:.55;ctx.fillStyle=n.color;
        for(const p of points){ctx.beginPath();ctx.arc(p.x,p.y,selected?1.15:.8,0,Math.PI*2);ctx.fill();}
      }
      ctx.globalAlpha=1;
    }
    drawRing(true);
    if(slice<100){ctx.globalAlpha=.9;ctx.fillStyle="#ffb300";for(let x=-1.15;x<=1.05;x+=.025)for(let y=-.95;y<=.85;y+=.025){const i=brainSdfForContour(x,y,limit);if(i){const q=pr({x,y,z:limit});ctx.fillRect(q.x,q.y,1.6,1.6)}}}
    ctx.globalAlpha=1;
  },[shell,pose,w,h,mode,slice,paths,selectedId,decoration,densityValues,style,activeNodes,positions,litZones,shown,constellation,screen]);
  const stop=()=>{onStop?.();};
  const zoom=(f:number)=>{stop();setPose(c=>zoomBrainAt(c,f,w/2,h/2,w,h));};
  const focusNode=(node:VisualNode)=>{stop();const p=node.core?{x:0,y:.02,z:.05}:snapToBrain(node.point.x,node.point.y,node.point.z<0?-1:1);setPose(c=>{const next={...c,yaw:Math.atan2(-p.x,p.z),pitch:clamp(p.y*.6,-.65,.65),zoom:Math.max(c.zoom,1.65),x:0,y:0};const q=projectEvidencePoint(p,next,w,h);return {...next,x:w/2-q.x,y:h*.51-q.y}})};
  const focus=()=>{if(selectedZone)focusNode(selectedZone)};
  return <div className={"mp-eb "+(trail?"mp-eb-trail":"")}>
    <div className="mp-eb-tools" aria-label="Brain display mode">
      {(["Surface","X-ray","Paths","Sources"] as const).map(m=><button key={m} aria-pressed={mode===m} onClick={()=>{stop();setMode(m)}}>{m}</button>)}
      <button aria-pressed={constellation} onClick={()=>setConstellation(v=>!v)}>Constellations</button>
      <button aria-pressed={onlyLinks} disabled={!selectedId} onClick={()=>{setOnlyLinks(v=>!v);setDirectoryPage(0)}}>Selected links</button>
      <button aria-pressed={pan} onClick={()=>setPan(v=>!v)}>Pan</button>
    </div>
    <div ref={container} className={"mp-eb-space "+(trail?"lt-space":"")} tabIndex={0} aria-label="Interactive evidence brain"
      onPointerDown={e=>{if(e.button!==0&&e.pointerType!=="touch")return;if(!fingers.current.size){moved.current=false;dragging.current=true;}fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});stop();}}
      onPointerMove={e=>{const prev=fingers.current.get(e.pointerId);if(!prev)return;const dx=e.clientX-prev.x,dy=e.clientY-prev.y;if(!moved.current&&Math.hypot(dx,dy)<4&&fingers.current.size===1)return;
        moved.current=true;if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);
        const other=[...fingers.current.entries()].find(([k])=>k!==e.pointerId)?.[1],b=e.currentTarget.getBoundingClientRect();
        if(other){const t=pinchTransform(prev,{x:e.clientX,y:e.clientY},other);setPose(c=>{const next=zoomBrainAt(c,t.ratio,t.anchor.x-b.left,t.anchor.y-b.top,b.width,b.height);return {...next,x:next.x+t.translation.x,y:next.y+t.translation.y}});}
        else setPose(c=>pan||e.shiftKey?{...c,x:c.x+dx,y:c.y+dy}:{...c,yaw:c.yaw+dx*.0085,pitch:clamp(c.pitch+dy*.006,-1.1,1.1)});
        fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});}}
      onPointerUp={e=>{fingers.current.delete(e.pointerId);if(!fingers.current.size)dragging.current=false;}} onPointerCancel={e=>{fingers.current.delete(e.pointerId);if(!fingers.current.size)dragging.current=false;}} onLostPointerCapture={e=>{fingers.current.delete(e.pointerId);if(!fingers.current.size)dragging.current=false;}}
      onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)){fingers.current.delete(e.pointerId);if(!fingers.current.size)dragging.current=false;}}}
      onKeyDown={e=>{if(e.target!==e.currentTarget)return;const arrows:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},a=arrows[e.key];if(a){e.preventDefault();stop();setPose(c=>pan||e.shiftKey?{...c,x:c.x+a[0]*32,y:c.y+a[1]*32}:{...c,yaw:c.yaw+a[0]*.2,pitch:clamp(c.pitch+a[1]*.15,-1.1,1.1)})}else if(e.key==="+"||e.key==="="){e.preventDefault();zoom(1.18)}else if(e.key==="-"){e.preventDefault();zoom(.85)}else if(e.key==="Home"){e.preventDefault();stop();setPose(INITIAL_BRAIN_POSE);setSlice(100)}}}>
      <canvas ref={canvas} aria-hidden="true"/>
      {screen.map(q=>{
        const active=q.n.id===selectedId,hot=active||linked.has(q.n.id);
        const choose=(e:React.MouseEvent)=>{if(!e.detail||!moved.current){stop();onSelect(q.n.id)}};
        return <button key={q.n.id} type="button" className="mp-eb-node mp-eb-numbered" aria-label={"Inspect "+q.n.title} aria-pressed={active} title={q.n.title} onClick={choose} style={{left:q.x,top:q.y,zIndex:active?12:hot?9:5,"--tone":q.n.color} as CSSProperties}>{recordNumbers.get(q.n.id)}{trail&&(active||q.y>120&&!screen.some(other=>other!==q&&(other.n.id===selectedId||other.y<q.y)&&Math.abs(other.x-q.x)<130&&Math.abs(other.y-q.y)<78))&&<span className="lt-node-caption" style={{left:Math.max(68-q.x,Math.min(0,w-q.x-68))+18}}>{q.n.title}<small>{q.n.category}</small></span>}</button>
      })}
      <div className="mp-eb-hud"><b>{mode==="Sources"||density?"EVIDENCE DENSITY":"SOURCE-BACKED BRAIN"}</b><small>{screen.length} / {nodes.length} record markers · {paths.length} displayed paths</small><small>{selectedZone?selectedZone.category+" · "+linked.size+" connected records":"Select a numbered marker or use the record directory"}</small><small>Illustrative information zones and decorative clusters · not measured brain activity</small></div>
      <div className="mp-eb-hint">{pan?"Drag to pan":"Drag to orbit · Shift + drag to pan"} · Wheel / pinch to zoom</div>
    </div>
    <div className={"mp-eb-camera "+(trail?"lt-camera":"")}><button aria-label={trail?"Zoom trail out":"Zoom brain out"} onClick={()=>zoom(.85)}><Minus size={14}/></button><output aria-label="Brain zoom">{Math.round(pose.zoom*100)}%</output><button aria-label={trail?"Zoom trail in":"Zoom brain in"} onClick={()=>zoom(1.18)}><Plus size={14}/></button><button aria-label="Focus brain node" onClick={focus} disabled={!selectedId}><Focus size={14}/> Focus</button><button aria-label={trail?"Reset trail camera":"Reset brain camera"} onClick={()=>{stop();setPose(INITIAL_BRAIN_POSE);setSlice(100)}}><RotateCcw size={14}/></button><label>Slice <input aria-label="Brain slice" type="range" min="15" max="100" value={slice} onChange={e=>setSlice(Number(e.target.value))}/></label>{onFocusBranch&&selectedId&&<button onClick={()=>onFocusBranch(selectedId)}>Open full event</button>}</div>
    {detail}
    <section className="mp-eb-directory" aria-label="Brain record directory">
      {selectedZone&&<div className="mp-eb-selection" aria-live="polite">
        <strong>{recordNumbers.get(selectedZone.id)} · {selectedZone.title}</strong><small>{selectedZone.category} · {linked.size} connected records</small>
        {litZones.length>0&&<div className="mp-eb-zone-list" aria-label="Highlighted information zones">{litZones.map(z=><div key={z.id} style={{"--zone":z.info.color} as CSSProperties}><strong>{z.info.label}</strong><span>{z.why}</span><small>{z.info.question}</small></div>)}</div>}
      </div>}
      <div className="mp-eb-directory-head"><strong>Record directory ({directory.length})</strong><label>Search records <input aria-label="Search brain records" value={query} onChange={e=>{setQuery(e.target.value);setDirectoryPage(0)}} placeholder="Title, category or marker"/></label></div>
      <div className="mp-eb-directory-list">
        {directory.slice(safeDirectoryPage*12,(safeDirectoryPage+1)*12).map(n=><button key={n.id} type="button" aria-pressed={n.id===selectedId} onClick={()=>{stop();if(!shown.has(n.id))focusNode(n);onSelect(n.id)}} style={{"--tone":n.color} as CSSProperties}><b>{recordNumbers.get(n.id)}</b><span>{n.title}<small>{n.category}{shown.has(n.id)?" · On brain":""}</small></span></button>)}
        {!directory.length&&<p>No records match. Clear the search or change the selected-links filter.</p>}
      </div>
      {directoryPages>1&&<div className="mp-eb-directory-pages"><button type="button" disabled={safeDirectoryPage===0} onClick={()=>setDirectoryPage(safeDirectoryPage-1)}>Previous records</button><span>{safeDirectoryPage+1} / {directoryPages}</span><button type="button" disabled={safeDirectoryPage>=directoryPages-1} onClick={()=>setDirectoryPage(safeDirectoryPage+1)}>Next records</button></div>}
    </section>
  </div>
}
// Use the same supplied signed-distance surface to draw the real cut plane.
function brainSdfForContour(x:number,y:number,z:number){const s=brainSdf(x,y,z);return (s<0)!==(brainSdf(x+.025,y,z)<0)||(s<0)!==(brainSdf(x,y+.025,z)<0);}

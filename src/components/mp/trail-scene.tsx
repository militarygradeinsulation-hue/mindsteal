import {useEffect,useMemo,useRef,useState,type CSSProperties,type Dispatch,type SetStateAction} from "react";
import {ArrowLeft,ArrowRight,Focus,Minus,Plus,RotateCcw} from "lucide-react";
import {palette,lensValue,shorten,type Moment,type TrailLens} from "@/lib/mindprint/life-trail";
import {chartDate,dateLabel} from "@/lib/mindprint/date-reconstruction";
import {cockpitHeight,cockpitX,type Point} from "@/lib/mindprint/mockup-spatial-geometry";
import type {EventBranch} from "@/lib/mindprint/trail-branches";
import {zonesFor,zonePoint} from "@/lib/mindprint/brain-zones";
import {EvidenceBrain,INITIAL_BRAIN_POSE,projectEvidencePoint,zoomBrainAt,type BrainPose,type VisualNode,type VisualEdge} from "./evidence-brain";

type Props={lens:TrailLens;rows:Moment[];selected?:Moment;pin?:Moment;onSelect:(id:string)=>void;terrain:boolean;undated:boolean;stop:()=>void;branches:EventBranch[];onBranch:(m:Moment)=>void;rehearsal?:{questions:string[];cue:number;onCue:(i:number)=>void};pose:BrainPose;setPose:Dispatch<SetStateAction<BrainPose>>;onInspect?:()=>void};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const hash=(s:string)=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const trailZones=(m:Moment)=>zonesFor([m.title,m.detail,m.reason,m.outcome,m.note?.feeling].filter(Boolean).join(" "),m.kind);
const nodePoint=(m:Moment):Point=>zonePoint(trailZones(m)[0].id,m.id);
export function TrailScene(props:Props){
  const {rows,selected,branches,onSelect,onBranch,terrain,lens,stop,pose,setPose,onInspect}=props;
  const linked=useMemo(()=>{
    const map=new Map(rows.map(m=>[m.id,m]));
    for(const b of branches)map.set(b.moment.id,b.moment);
    return map;
  },[rows,branches]);
  const nodes=useMemo<VisualNode[]>(()=>[...linked.values()].map(m=>({
    id:m.id,title:lens==="All"?m.title:lensValue(m,lens)||m.title,category:m.kind+" / "+(chartDate(m).slice(0,4)||"Undated"),
    color:palette[m.kind],weight:m.sourceKey?1:0,point:nodePoint(m),zones:trailZones(m),
  })),[linked,lens]);
  const edges=useMemo<VisualEdge[]>(()=>{
    const map=new Map<string,VisualEdge>();
    for(const m of linked.values())if(m.prior&&linked.has(m.prior)){const key=[m.id,m.prior].sort().join("|");map.set(key,{a:m.id,b:m.prior,kind:m.note?.reported?"Reported link":"Possible link",dashed:!m.note?.reported});}
    if(selected)for(const b of branches){const key=[selected.id,b.moment.id].sort().join("|");if(!map.has(key))map.set(key,{a:selected.id,b:b.moment.id,kind:b.kind,dashed:b.kind!=="Same saved source"&&b.kind!=="Reported link"});}
    return [...map.values()];
  },[linked,selected,branches]);
  const select=(id:string)=>{stop();const m=linked.get(id);if(!m)return;if(rows.some(r=>r.id===id))onSelect(id);else onBranch(m);};
  if(!terrain)return <EvidenceBrain nodes={nodes} edges={edges} selectedId={selected?.id} onSelect={select} trail viewPose={pose} onPose={setPose} onStop={stop} onFocusBranch={onInspect?()=>onInspect():undefined}/>;
  return <TerrainTrail {...props}/>;
}
function eventTime(m:Moment){const n=Date.parse(chartDate(m).length===4?chartDate(m)+"-01-01":chartDate(m));return Number.isFinite(n)?n:0;}
function road(u:number):Point{return{x:(u-.5)*3.35,y:.16,z:cockpitX(u*228)/9};}
function land(u:number,offset:number):Point{
  const z=u*228,worldX=cockpitX(z)+offset*12;
  return{x:(u-.5)*3.35,y:-.69+cockpitHeight(worldX,z)/10,z:worldX/9};
}
type Gate={id:string;title:string;sub:string;point:Point;color:string;select:()=>void;active:boolean;branch?:boolean};
function TerrainTrail({rows,selected,pin,terrain,undated,lens,stop,branches,onBranch,onSelect,rehearsal,pose,setPose,onInspect}:Props){
  const box=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const [size,setSize]=useState({w:720,h:520}),[pan,setPan]=useState(false);
  const fingers=useRef(new Map<number,{x:number;y:number}>()),moved=useRef(false);
  const stopRef=useRef(stop);stopRef.current=stop;
  const idx=rows.findIndex(r=>r.id===selected?.id),start=Math.floor(Math.max(0,idx)/30)*30;
  const page=useMemo(()=>rows.slice(start,start+30),[rows,start]);
  const {w,h}=size;
  const gates=useMemo<Gate[]>(()=>{
    if(rehearsal)return rehearsal.questions.map((q,i)=>({id:"cue-"+i,title:q,sub:"Cue "+(i+1),point:road((i+1)/(rehearsal.questions.length+1)),color:i===rehearsal.cue?"#ffb300":"#36dcff",select:()=>rehearsal.onCue(i),active:i===rehearsal.cue}));
    const lo=page.length?eventTime(page[0]):0,hi=page.length?eventTime(page[page.length-1]):0;
    const main=page.map((m,i)=>{
      const evenly=page.length<2?.5:i/(page.length-1);
      const u=undated||hi===lo?evenly:.72*(eventTime(m)-lo)/(hi-lo)+.28*evenly;
      const p=road(u);p.z+=(i%2?-.10:.10);p.y+=(i%3-1)*.055;
      return {id:m.id,title:lens==="All"?m.title:lensValue(m,lens)||m.title,sub:(dateLabel(m))+" · "+m.kind,point:p,color:palette[m.kind],select:()=>onSelect(m.id),active:m.id===selected?.id};
    });
    const target=main.find(g=>g.active);
    if(target)for(const [i,b] of branches.filter(b=>!page.some(r=>r.id===b.moment.id)).slice(0,8).entries()){
      const a=i*Math.PI/4,point={x:target.point.x+Math.cos(a)*.62,y:target.point.y+.34,z:target.point.z+Math.sin(a)*.62};
      main.push({id:b.moment.id,title:b.moment.title,sub:b.kind,point,color:"#ff95b1",select:()=>onBranch(b.moment),active:false,branch:true} as Gate);
    }
    return main;
  },[page,selected?.id,lens,undated,branches,onBranch,onSelect,rehearsal]);
  const positions=gates.map(g=>({...projectEvidencePoint(g.point,pose,w,h),g}));
  useEffect(()=>{
    const el=box.current;if(!el)return;
    const resize=()=>{if(el.clientWidth&&el.clientHeight)setSize(s=>s.w===el.clientWidth&&s.h===el.clientHeight?s:{w:el.clientWidth,h:el.clientHeight})};
    resize();const ro=new ResizeObserver(resize);ro.observe(el);
    const wheel=(e:WheelEvent)=>{if(!e.deltaY)return;e.preventDefault();e.stopPropagation();stopRef.current();const b=el.getBoundingClientRect(),d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?b.height:1);setPose(c=>zoomBrainAt(c,Math.exp(-clamp(d,-240,240)*.002),e.clientX-b.left,e.clientY-b.top,b.width,b.height));};
    el.addEventListener("wheel",wheel,{passive:false});return()=>{ro.disconnect();el.removeEventListener("wheel",wheel)};
  },[setPose]);
  useEffect(()=>{
    const cv=canvas.current,ctx=cv?.getContext("2d");if(!cv||!ctx)return;
    const dpr=Math.min(1.6,devicePixelRatio||1);if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,"#01060b");sky.addColorStop(.45,"#062230");sky.addColorStop(1,"#010407");ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    const pr=(p:Point)=>projectEvidencePoint(p,pose,w,h);
    const line=(points:Point[],color:string,width:number,alpha:number,dash:number[]=[])=>{ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();for(const [i,p] of points.entries()){const q=pr(p);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)}ctx.stroke();ctx.setLineDash([])};
    // The supplied cockpit's valley is a neutral spatial guide, not conviction or emotion.
    for(let i=0;i<=40;i++)line(Array.from({length:37},(_,j)=>land(i/40,(j-18)/13)),"#36dcff",.7,.20);
    for(let j=-18;j<=18;j++)line(Array.from({length:41},(_,i)=>land(i/40,j/13)),"#36dcff",.6,.16);
    const track=Array.from({length:121},(_,i)=>road(i/120));
    line(track,"#36dcff",11,.08);line(track,"#36dcff",2.2,.78,undated&&!rehearsal?[3,6]:[]);
    const active=gates.find(g=>g.active);
    for(const g of gates){
      if(g.branch&&active){line([active.point,g.point],g.color,1.5,.8,[4,5]);continue;}
      const p=g.point;line([p,{...p,y:-.68}],g.color,.8,.44);
      const s=g.active?.19:.12;
      const frame=[{...p,y:p.y-s,z:p.z-s},{...p,y:p.y-s,z:p.z+s},{...p,y:p.y+s,z:p.z+s},{...p,y:p.y+s,z:p.z-s},{...p,y:p.y-s,z:p.z-s}];
      line(frame,g.color,g.active?8:4,g.active?.13:.08);line(frame,g.color,g.active?2.5:1.2,.94);
    }
    ctx.globalAlpha=1;
  },[gates,pose,w,h,undated,rehearsal]);
  const zoom=(f:number)=>{stop();setPose(c=>zoomBrainAt(c,f,w/2,h/2,w,h))};
  const turn=(n:number)=>{stop();setPose(c=>({...c,yaw:c.yaw+n}))};
  const focus=()=>{const g=gates.find(g=>g.active);if(!g)return;stop();setPose(c=>{const next={...c,zoom:Math.max(c.zoom,1.45),x:0,y:0},p=projectEvidencePoint(g.point,next,w,h);return {...next,x:w/2-p.x,y:h*.51-p.y}})};
  return <div className="lt-scene lt-terrain-scene">
    <div ref={box} className="lt-space lt-terrain-space" aria-label={rehearsal?"Interactive meeting rehearsal gates":"Interactive chronological terrain"} tabIndex={0}
      onPointerDown={e=>{if(e.button!==0&&e.pointerType!=="touch")return;if(!fingers.current.size)moved.current=false;fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});stop();}}
      onPointerMove={e=>{const p=fingers.current.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;if(!moved.current&&Math.hypot(dx,dy)<4&&fingers.current.size===1)return;moved.current=true;if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);const other=[...fingers.current.entries()].find(([id])=>id!==e.pointerId)?.[1],b=e.currentTarget.getBoundingClientRect();if(other){const d=(x:number,y:number)=>Math.max(8,Math.hypot(x-other.x,y-other.y));setPose(c=>zoomBrainAt(c,d(e.clientX,e.clientY)/d(p.x,p.y),(other.x+p.x)/2-b.left,(other.y+p.y)/2-b.top,b.width,b.height));}else setPose(c=>pan||e.shiftKey?{...c,x:c.x+dx,y:c.y+dy}:{...c,yaw:c.yaw+dx*.0085,pitch:clamp(c.pitch+dy*.006,-1.1,1.1)});fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY})}}
      onPointerUp={e=>fingers.current.delete(e.pointerId)} onPointerCancel={e=>fingers.current.delete(e.pointerId)} onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId))fingers.current.delete(e.pointerId)}}>
      <canvas ref={canvas} aria-hidden="true"/>
      <div className="lt-hud">{rehearsal?"REHEARSAL COCKPIT / SELECT A CUE":"CHRONOLOGICAL TERRAIN / "+(start+1)+"–"+(start+page.length)+" of "+rows.length}<br/><small>{rehearsal?"Interview preparation, not a prediction of reaction":"Event spacing is illustrative; links are source-labelled"}</small></div>
      {positions.map(({g,x,y,depth})=><button type="button" key={g.id} className="lt-terrain-gate" style={{left:x,top:y,zIndex:g.active?12:Math.round(depth)+6,"--tone":g.color} as CSSProperties} aria-label={rehearsal?g.sub+": "+g.title:"Inspect "+g.title} aria-pressed={g.active} onClick={e=>{if(!e.detail||!moved.current){stop();g.select()}}}><i/><span><small>{g.sub}</small>{shorten(g.title,27)}</span></button>)}
      <div className="lt-instruct">Drag to orbit · Shift + drag to pan · Wheel / pinch to zoom · Click gates</div>
    </div>
    {rehearsal&&<div className="lt-rehearsal-gates" aria-label="Rehearsal checkpoints">{rehearsal.questions.map((q,i)=><button type="button" key={i} aria-pressed={rehearsal.cue===i} onClick={()=>rehearsal.onCue(i)}><small>0{i+1}</small>{shorten(q,50)}</button>)}</div>}
    <div className="lt-camera"><button aria-label="Rotate trail left" onClick={()=>turn(-.25)}><ArrowLeft size={14}/></button><button aria-label="Rotate trail right" onClick={()=>turn(.25)}><ArrowRight size={14}/></button><button aria-label="Zoom trail out" onClick={()=>zoom(.85)}><Minus size={14}/></button><output aria-label="Trail zoom">{Math.round(pose.zoom*100)}%</output><button aria-label="Zoom trail in" onClick={()=>zoom(1.18)}><Plus size={14}/></button><button aria-label="Focus trail event" onClick={focus}><Focus size={14}/></button><button aria-pressed={pan} onClick={()=>setPan(v=>!v)}>Pan</button><button aria-label="Reset trail camera" onClick={()=>{stop();setPose(INITIAL_BRAIN_POSE)}}><RotateCcw size={14}/></button>{onInspect&&!rehearsal&&<button onClick={onInspect}>Open full event</button>}</div>
  </div>;
}

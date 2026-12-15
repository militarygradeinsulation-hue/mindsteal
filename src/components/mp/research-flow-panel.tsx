import { useEffect, useMemo, useRef, useState, type PointerEvent, type Dispatch, type SetStateAction } from "react";
import { ArrowRight, Brain, FileSearch, Minus, Plus, RotateCcw, ShieldCheck, Maximize2, Minimize2 } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { savedResearchFlow, isActiveResearchPhase, type ResearchFlow, type FlowSource } from "@/lib/mindprint/research-flow";
import type { Mindprint } from "@/lib/mindprint/types";
import { DEFAULT_CAMERA, normalizeCamera, projectPoint } from "@/lib/mindprint/spatial-investigation";
import { EvidenceBrain,type BrainPose,type VisualNode,type VisualEdge } from "./evidence-brain";
import "./research-flow.css";

type Point = {x:number;y:number;z:number};
const ell=(x:number,y:number,z:number,cx:number,cy:number,cz:number,rx:number,ry:number,rz:number)=>
  (Math.hypot((x-cx)/rx,(y-cy)/ry,(z-cz)/rz)-1)*Math.min(rx,ry,rz);
const smoothMin=(a:number,b:number,k:number)=>{const h=Math.max(0,Math.min(1,.5+.5*(b-a)/k));return b*(1-h)+a*h-k*h*(1-h)};
// Adapted from the supplied particle-shell mockup. This is illustrative
// geometry, not anatomical mapping, identity recognition or measured activity.
function parts(x:number,y:number,z:number){
  const az=Math.abs(z);
  let c=ell(x,y,az,.42,.06,.31,.56,.46,.34);
  c=smoothMin(c,ell(x,y,az,-.15,.2,.34,.6,.46,.37),.12);
  c=smoothMin(c,ell(x,y,az,-.74,-.03,.28,.36,.34,.29),.12);
  c=smoothMin(c,ell(x,y,az,.06,-.33,.42,.5,.21,.22),.06);
  c=Math.max(c,.025-az);
  const cb=ell(x,y,az,-.58,-.47,.22,.3,.19,.27);
  const pax=x+.2,pay=y+.36,bx=-.1,by=-.62;
  const h=Math.max(0,Math.min(1,(pax*bx+pay*by)/(bx*bx+by*by)));
  const stem=Math.hypot(pax-bx*h,pay-by*h,z)-.12;
  return [c,cb,stem];
}
const shell=(x:number,y:number,z:number)=>Math.min(...parts(x,y,z));
function seededRandom(a:number){return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
/** Original mockup's particle shell (5,200 points), surface normals and fold shading.
 * Decorative particles never represent a number of documents or people. */
export function particles(){
  const rand=seededRandom(11),e=.002;
  const points:{from:Point;to:Point;normal:Point;groove:number;delay:number;lane:number}[]=[];
  for(let i=0;i<15600&&points.length<5200;i++){
    let x=-1.15+2.2*rand(),y=-1+1.85*rand(),z=-.85+1.7*rand();
    for(let j=0;j<5;j++){
      const d=shell(x,y,z);if(Math.abs(d)<.0015)break;
      const dx=shell(x+e,y,z)-d,dy=shell(x,y+e,z)-d,dz=shell(x,y,z+e)-d;
      const l=Math.hypot(dx,dy,dz)||1;x-=d*dx/l;y-=d*dy/l;z-=d*dz/l;
    }
    if(Math.abs(shell(x,y,z))>.004||y<-.95)continue;
    const dx=shell(x+e,y,z)-shell(x-e,y,z),dy=shell(x,y+e,z)-shell(x,y-e,z),dz=shell(x,y,z+e)-shell(x,y,z-e);
    const l=Math.hypot(dx,dy,dz)||1,pr=parts(x,y,z),az=Math.abs(z);
    const part=pr[2]<=Math.min(pr[0],pr[1])+1e-4?2:pr[1]<=pr[0]?1:0;
    const wx=x+.08*Math.sin(9*y+5*az),wy=y+.08*Math.sin(8*x+6*az);
    const groove=part===1?Math.sin(48*y+6*x):part===2?-.2:Math.sin(30*wx+5*Math.sin(7*wy+2*az)+3*Math.sin(11*wy-4*wx));
    const a=rand()*Math.PI*2,b=rand()*2-1,r=2.6+rand()*.5;
    points.push({from:{x:Math.cos(a)*Math.sqrt(1-b*b)*r,y:b*r,z:Math.sin(a)*Math.sqrt(1-b*b)*r},to:{x:x*1.5,y:y*1.5,z:z*1.5},normal:{x:dx/l,y:dy/l,z:dz/l},groove,delay:rand()*.22,lane:Math.floor(rand()*23)});
  }
  return points;
}
const ease=(n:number)=>{const t=Math.min(1,Math.max(0,n));return t*t*(3-2*t)};
const stages=["Source intake","Review sources","Extract evidence","Save profile"] as const;
const short=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s;
type Props={flow:ResearchFlow;graph?:{nodes:VisualNode[];edges:VisualEdge[];availableCount:number};selectedRecordId?:string;onInspectRecord?:(id:string)=>void;brainPose?:BrainPose;setBrainPose?:Dispatch<SetStateAction<BrainPose>>;onShowPatterns?:()=>void;embedded?:boolean;selectedSourceKey?:string;onInspectSource?:(source:FlowSource)=>void;sourceCounts?:ReadonlyMap<string,number>;onShowGraph?:()=>void;onBrain?:()=>void;onEvidence?:()=>void;onWorkspace?:()=>void;onTrail?:()=>void;immersive?:boolean;onExit?:()=>void};

export function ResearchFlowPanel({flow,onBrain,onEvidence,onWorkspace,onTrail,immersive=false,onExit,embedded=false,selectedSourceKey,onInspectSource,sourceCounts,onShowGraph,graph,selectedRecordId,onInspectRecord,brainPose,setBrainPose,onShowPatterns}:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const bloomCanvas=useRef<HTMLCanvasElement|null>(null);
  const [full,setFull]=useState(false);
  const [size,setSize]=useState({width:620,height:315});
  const [camera,setCamera]=useState(DEFAULT_CAMERA);
  const [motion,setMotion]=useState(false);
  const [motionPaused,setMotionPaused]=useState(false);
  const collecting=isActiveResearchPhase(flow.phase);
  const [progress,setProgress]=useState(1);
  const [speed,setSpeed]=useState(1);
  const [playing,setPlaying]=useState(false);
  const live=!!(embedded&&graph&&onInspectRecord&&flow.phase==="saved"&&progress>=1);
  const dots=useMemo(()=>live?[]:particles(),[live]);
  const drag=useRef<{id:number;x:number;y:number}|null>(null);
  const mapped=flow.mapped;
  const anchors=useMemo(()=>{const shown=flow.sources.slice(0,23);return shown.map((source,i)=>{const y=1-2*(i+.5)/shown.length,a=i*2.39996,r=Math.sqrt(1-y*y);return {source,...projectPoint({x:Math.cos(a)*r*2.48,y:y*2.05,z:Math.sin(a)*r*2.48},{...camera,zoom:camera.zoom*.93},size.width,size.height)};});},[flow.sources,camera,size]);
  useEffect(()=>{
    const m=matchMedia("(prefers-reduced-motion: reduce)");
    const apply=()=>{setMotion(!m.matches);if(m.matches){setPlaying(false);setProgress(1)}};
    apply();m.addEventListener("change",apply);return()=>m.removeEventListener("change",apply);
  },[]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const resize=()=>{const b=el.getBoundingClientRect();if(b.width&&b.height)setSize({width:Math.round(b.width),height:Math.round(b.height)})};
    resize();const observer=new ResizeObserver(resize);observer.observe(el);return()=>observer.disconnect();
  },[live]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{if(!e.deltaY)return;e.preventDefault();setCamera(c=>normalizeCamera({...c,zoom:c.zoom*Math.exp(-Math.max(-240,Math.min(240,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?240:1)))*.0018)}))};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[live]);
  useEffect(()=>{setPlaying(false);setProgress(1)},[flow.name,flow.phase]);
  useEffect(()=>{setCamera(DEFAULT_CAMERA);setMotionPaused(false)},[flow.name]);
  useEffect(()=>{
    if(!playing||!motion||!mapped)return;
    let frame=0,last=0;
    const tick=(now:number)=>{
      if(!last)last=now;
      if(document.hidden){last=now;frame=requestAnimationFrame(tick);return}
      if(now-last>=33){const step=Math.min(now-last,100)/4500*speed;last=now;setProgress(p=>Math.min(1,p+step))}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[playing,motion,mapped,speed]);
  useEffect(()=>{if(progress>=1)setPlaying(false)},[progress]);
  useEffect(()=>{
    const cv=canvas.current,ctx=cv?.getContext("2d");if(!cv||!ctx)return;
    const {width:w,height:h}=size,dpr=Math.min(1.5,window.devicePixelRatio||1);
    if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
    const animate=collecting&&motion&&!motionPaused;
    const draw=(seconds:number)=>{
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const c={...camera,zoom:camera.zoom*.93},center={x:w/2,y:h/2};
    const p=(v:Point)=>projectPoint(v,c,w,h);
    // Ambient movement follows the actual phase, not estimated completion.
    // A pending search has no discovered documents until the server returns.
    const wave=.5+.5*Math.sin(seconds*1.5);
    const signalReady=flow.phase==="saving"&&flow.metrics.some(m=>m.label==="Extracted signals (before review)"&&m.value>0);
    const t=mapped?progress:signalReady?.43+.24*wave:flow.phase==="extracting"?.12+.16*wave:0;
    const lock=ease((t-.48)/.22),morph=ease((t-.65)/.35);
    const searchMotion=animate?seconds:0;
    const glow=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,Math.min(w,h)*.5);
    glow.addColorStop(0,"rgba(0,168,219,.16)");glow.addColorStop(.55,"rgba(0,108,148,.035)");glow.addColorStop(1,"transparent");
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    const line=(a:Point,b:Point)=>{const u=p(a),v=p(b);ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y)};
    // Three gimbal rings with the original cyan/amber scan treatment.
    for(let ring=0;ring<3;ring++){
      const r=(2.05-ring*.2)*(1-.30*lock)+.25*morph,tilt=.25+ring*.85+Math.sin(searchMotion*.55+ring)* (collecting?.30:0);
      const precession=searchMotion*(ring%2===0?.28:-.35);
      const ringPoint=(a:number,rad:number)=>{const x=Math.cos(a)*rad,y=Math.sin(a)*rad*Math.cos(tilt),z=Math.sin(a)*rad*Math.sin(tilt);return {x:x*Math.cos(precession)-z*Math.sin(precession),y,z:x*Math.sin(precession)+z*Math.cos(precession)}};
      ctx.beginPath();ctx.strokeStyle=lock>.55?"#ffb300":"#36dcff";ctx.lineWidth=ring===0?1.5:.8;ctx.globalAlpha=(.66-ring*.14)*(1-morph);
      for(let j=0;j<=96;j++){const q=p(ringPoint(j*Math.PI/48,r));j?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)}
      ctx.stroke();ctx.beginPath();
      for(let j=0;j<72;j++){const a=j*Math.PI/36;line(ringPoint(a,r),ringPoint(a,r+(j%6===0?.1:.04)))}
      ctx.globalAlpha=.33*(1-morph);ctx.stroke();
      if(collecting){
        const head=searchMotion*(ring%2===0?1.65:-1.25)+ring*2.1;
        ctx.beginPath();ctx.globalAlpha=.85;ctx.strokeStyle=signalReady?"#ffb300":"#91f6ff";ctx.lineWidth=2.5;
        for(let j=0;j<=24;j++){const q=p(ringPoint(head-j*.045,r));j?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)}ctx.stroke();
      }
    }
    // The streams have one anchor per actual source, not one per imaginary provider.
    const shown=flow.sources.slice(0,23);
    const projected=new Map<string,{x:number;y:number}>();
    const packet=(from:{x:number;y:number},to:{x:number;y:number},offset:number,color:string)=>{
      const t=((searchMotion*.55+offset)%1+1)%1;const x=from.x+(to.x-from.x)*t,y=from.y+(to.y-from.y)*t;
      ctx.globalAlpha=.85;ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(x-(to.x-from.x)*.055,y-(to.y-from.y)*.055);ctx.lineTo(x,y);ctx.stroke();
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,2.4,0,Math.PI*2);ctx.fill();
    };
    shown.forEach((source,i)=>{
      const y=1-2*(i+.5)/shown.length,a=i*2.39996,r=Math.sqrt(1-y*y),q=p({x:Math.cos(a)*r*2.48,y:y*2.05,z:Math.sin(a)*r*2.48});
      if(source.sourceKey)projected.set(source.sourceKey,q);
      const chosen=!!source.sourceKey&&source.sourceKey===selectedSourceKey;
      ctx.globalAlpha=(.4+q.perspective*.12)*(1-morph);ctx.strokeStyle=chosen?"#ffbc65":"#36dcff";ctx.lineWidth=chosen?2:1;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(center.x,center.y);ctx.stroke();
      if(morph<.98){ctx.fillStyle=chosen?"#ffcf83":"#bff4ff";ctx.fillRect(q.x-2,q.y-2,4,4)}
      if(collecting){ctx.globalAlpha=.4;ctx.strokeStyle="#36dcff";ctx.beginPath();ctx.arc(q.x,q.y,4+3*(.5+.5*Math.sin(searchMotion*3+i)),0,Math.PI*2);ctx.stroke();packet(q,center,i*.173,"#bff4ff")}
      if(!embedded&&w>=590&&i<10&&morph<.7){ctx.font="9px ui-monospace,monospace";ctx.fillStyle="#8cdaeb";ctx.globalAlpha=.85;ctx.fillText(short(source.label.toUpperCase(),24),Math.max(8,Math.min(w-145,q.x+7)),Math.max(70,Math.min(h-76,q.y-7)))}
    });
    // The amber paths connect only real captured sources sharing extracted topics.
    (flow.connections??[]).forEach((edge,i)=>{
      const a=projected.get(edge.from),b=projected.get(edge.to);if(!a||!b)return;
      const bend={x:(a.x+b.x)/2+(center.x-(a.x+b.x)/2)*.32,y:(a.y+b.y)/2+(center.y-(a.y+b.y)/2)*.32};
      ctx.globalAlpha=.62;ctx.strokeStyle="#ffbc65";ctx.lineWidth=1+Math.min(2,edge.signals.length*.35);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(bend.x,bend.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      if(collecting){packet(a,bend,i*.21,"#ffcf83");packet(bend,b,i*.21+.5,"#ffcf83")}
    });
    ctx.globalCompositeOperation="lighter";
    const cy=Math.cos(c.yaw),sy=Math.sin(c.yaw),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch);
    for(let i=0;i<dots.length;i+=(animate?(w<480?4:2):(w<480?2:1))){
      const dot=dots[i],u=ease((t-dot.delay)/.56),m=ease((t-.62-dot.delay*.45)/.29);
      const a=dot.from,b=dot.to,rad=1-.73*u;
      const turn=searchMotion*(.15+(dot.lane%4)*.045),cs=Math.cos(turn),sn=Math.sin(turn);
      const drift=collecting?1+.09*Math.sin(searchMotion*1.65+dot.delay*17+dot.lane):1;
      const q=p({x:(a.x*cs-a.z*sn)*rad*drift*(1-m)+b.x*m,y:a.y*rad*drift*(1-m)+b.y*m,z:(a.x*sn+a.z*cs)*rad*drift*(1-m)+b.z*m});
      const face=dot.normal.y*sp+(-dot.normal.x*sy+dot.normal.z*cy)*cp;
      // Rim light traces the silhouette; ridges and grooves carry the folds.
      const rim=Math.pow(1-Math.abs(face),3);
      const ridge=dot.groove>.15;
      const surface=face<-.05?.06+rim*.45:Math.min(1,(.22+.78*Math.max(0,face))*(ridge?1:.3)+rim*.85);
      ctx.globalAlpha=morph>.15?surface:(q.depth<0?.55:1)*(collecting?.25+.46*(.5+.5*Math.sin(searchMotion*2+dot.lane*.7+dot.delay*11)):.36+.25*u);
      ctx.fillStyle=m>.65?(rim>.55||dot.groove>.7?"#bff4ff":ridge?"#36dcff":"#1f8fb0"):lock>.65?"#ffd69a":"#36dcff";
      const r=Math.max(.7,(m>.65?(.9+1.0*Math.max(0,face)):1.25)*q.perspective*1.15);
      ctx.fillRect(q.x-r/2,q.y-r/2,r,r);
    }
    // Soft bloom: a quarter-size copy of the frame, blurred and added back.
    const bloom=bloomCanvas.current??(bloomCanvas.current=document.createElement("canvas"));
    const bw=Math.max(1,Math.round(cv.width/4)),bh=Math.max(1,Math.round(cv.height/4));
    if(bloom.width!==bw||bloom.height!==bh){bloom.width=bw;bloom.height=bh}
    const bctx=bloom.getContext("2d");
    if(bctx&&typeof ctx.filter==="string"){
      bctx.globalCompositeOperation="copy";bctx.drawImage(cv,0,0,bw,bh);
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=.55;ctx.filter="blur("+Math.round(5*dpr)+"px)";ctx.drawImage(bloom,0,0,cv.width,cv.height);ctx.restore();
    }
    ctx.globalCompositeOperation="source-over";
    if(morph<.85){
      const gr=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,46);
      gr.addColorStop(0,lock>.6?"rgba(255,230,180,1)":"rgba(220,250,255,1)");gr.addColorStop(.25,lock>.6?"rgba(255,179,0,.7)":"rgba(54,220,255,.6)");gr.addColorStop(1,"transparent");
      ctx.globalAlpha=1-morph;ctx.fillStyle=gr;ctx.fillRect(center.x-46,center.y-46,92,92);
    }
    if(lock>.05&&morph<.95){
      const r=32+42*(1-lock);ctx.globalAlpha=lock*(1-morph);ctx.strokeStyle="#ffb300";ctx.lineWidth=2;ctx.shadowColor="#ffb300";ctx.shadowBlur=9;ctx.beginPath();
      for(const x of [-1,1])for(const y of [-1,1]){const a=center.x+x*r,b=center.y+y*r;ctx.moveTo(a,b-y*12);ctx.lineTo(a,b);ctx.lineTo(a-x*12,b)}
      ctx.stroke();ctx.shadowBlur=0;
    }
    ctx.globalAlpha=.55;ctx.strokeStyle="#36dcff";ctx.lineWidth=1;ctx.beginPath();
    for(const x of [-1,1])for(const y of [-1,1]){const a=x<0?13:w-13,b=y<0?58:h-60;ctx.moveTo(a,b-y*18);ctx.lineTo(a,b);ctx.lineTo(a-x*18,b)}
    ctx.stroke();ctx.globalAlpha=1;
    };
    // Render directly to canvas rather than updating React state each frame.
    // A 30 fps cap, adaptive particle density and hidden-tab pause bound cost.
    let frame=0,last=0,elapsed=0;
    draw(0);
    if(animate){
      const tick=(now:number)=>{
        if(document.hidden){last=0;frame=requestAnimationFrame(tick);return}
        if(!last)last=now;
        if(now-last>=33){elapsed+=Math.min(now-last,100)/1000;last=now;draw(elapsed)}
        frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
    }
    return()=>cancelAnimationFrame(frame);
  },[size,camera,progress,mapped,flow.phase,flow.sources,flow.connections,flow.metrics,dots,selectedSourceKey,embedded,live,collecting,motion,motionPaused]);
  function down(e:PointerEvent<HTMLCanvasElement>){
    if(e.button!==0||!e.isPrimary)return;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent<HTMLCanvasElement>){
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;d.x=e.clientX;d.y=e.clientY;
    setCamera(c=>normalizeCamera({...c,yaw:c.yaw+dx*.009,pitch:c.pitch+dy*.009}));
  }
  function end(e:PointerEvent<HTMLCanvasElement>){if(drag.current?.id===e.pointerId)drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}
  const zoom=(factor:number)=>setCamera(c=>normalizeCamera({...c,zoom:c.zoom*factor}));
  return <section className={"mp-rf"+(immersive?" mp-rf-immersive":"")+(embedded?" mp-rf-embedded":"")} data-phase={flow.phase} data-motion={collecting&&motion&&!motionPaused?"active":"still"} aria-label="Mindprint research sequence">
    <header className="mp-rf-head"><div><span className="mp-rf-kicker"><FileSearch size={13}/> MINDPRINT / RESEARCH FLOW</span><h2>{flow.name}</h2>{(flow.role||flow.company)&&<p>{[flow.role,flow.company].filter(Boolean).join(" · ")}</p>}</div><span className="mp-rf-status" data-phase={flow.phase}>{flow.phase==="saved"?"SAVED PROFILE":flow.phase==="limited"?"REVIEW REQUIRED":flow.phase==="review"?"RESULTS AVAILABLE":flow.phase.toUpperCase()}</span></header>
    <div className="mp-rf-grid">
      <div className="mp-rf-sequence"><span className="mp-rf-kicker">RESEARCH SEQUENCE</span><ol>{stages.map((stage,i)=><li key={stage} data-state={i<flow.completed?"complete":i===flow.completed?"current":"waiting"}><span>0{i+1}</span><div>{stage}<small>{i<flow.completed?flow.phase==="saved"?"Saved view":"Complete":i===flow.completed?flow.phase==="limited"?"Needs review":flow.phase==="review"?"Review available": "Current step":"Pending"}</small></div></li>)}</ol><p className="mp-rf-explain"><ShieldCheck size={15}/> Professional sources and traceable passages only. No biometric identity or clinical claims.</p></div>
      <div className={"mp-rf-stage"+(live?" mp-rf-live":"")}>
        {live&&graph&&onInspectRecord?<><div className="mp-rf-live-title"><strong>LIVE EVIDENCE NETWORK</strong><small>Every highlighted path ends at a saved record. Select a node to inspect it.</small></div><div className="mp-rf-live-brain"><EvidenceBrain nodes={graph.nodes} edges={graph.edges} selectedId={selectedRecordId} onSelect={onInspectRecord} viewPose={brainPose} onPose={setBrainPose}/></div>{graph.availableCount>graph.nodes.length&&<p className="mp-rf-live-limit">Showing {graph.nodes.length} of {graph.availableCount} records. Select a capture or use filters to explore more.</p>}</>:<>        <div className="mp-rf-stage-label">{mapped?"RECONSTRUCTION PLAYBACK":flow.phase==="searching"?"SEARCHING FOR SOURCES":flow.phase==="extracting"?"EXTRACTING EVIDENCE":flow.phase==="saving"?"ASSEMBLING SOURCE FIELD":"SOURCE INTAKE"}<small>Illustrative 3D field · not measured activity</small></div>
        <canvas ref={canvas} role="img" aria-label="Illustrative three-dimensional research field. Drag to orbit or use arrow keys. Scroll to zoom." tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={e=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();setCamera(c=>normalizeCamera({...c,yaw:c.yaw+(e.key==="ArrowLeft"?-.2:e.key==="ArrowRight"?.2:0),pitch:c.pitch+(e.key==="ArrowUp"?-.2:e.key==="ArrowDown"?.2:0)}))}}}/>
        {onInspectSource&&anchors.map(({source,x,y},i)=>source.sourceKey&&x>14&&x<size.width-14&&y>56&&y<size.height-58?<button type="button" key={source.sourceKey} className="mp-rf-source-anchor" style={{left:x,top:y}} aria-label={"Inspect capture "+source.label} aria-pressed={selectedSourceKey===source.sourceKey} onClick={()=>{setPlaying(false);setProgress(1);onInspectSource(source)}} title={source.label}><i/><span>{i+1}</span></button>:null)}
        {collecting&&<div className="mp-rf-motion-controls"><span>{flow.phase==="searching"?"Research active · waiting for source results":flow.phase==="extracting"?"Processing submitted text":(flow.connections?.length??0)>0?"Amber paths: shared extracted topics · not causal links":"Waiting for save confirmation"}</span>{motion&&<button type="button" aria-pressed={motionPaused} onClick={()=>setMotionPaused(v=>!v)}>{motionPaused?"Resume motion":"Pause motion"}</button>}</div>}
        <div className="mp-rf-camera">{!embedded&&<button type="button" aria-label={immersive?"Exit full screen":"Expand research flow"} onClick={()=>immersive?onExit?.():setFull(true)}>{immersive?<Minimize2 size={14}/>:<Maximize2 size={14}/>}</button>}<button type="button" onClick={()=>zoom(.8)} aria-label="Research zoom out"><Minus size={14}/></button><span>{Math.round(camera.zoom*100)}%</span><button type="button" onClick={()=>zoom(1.25)} aria-label="Research zoom in"><Plus size={14}/></button><button type="button" onClick={()=>setCamera(DEFAULT_CAMERA)} aria-label="Reset research camera"><RotateCcw size={14}/></button></div>
</>}
        {mapped&&motion&&<div className={live?"mp-rf-replay mp-rf-live-replay":"mp-rf-replay"}><button type="button" onClick={()=>{setProgress(0);setPlaying(true)}}>Replay research sequence</button><button type="button" onClick={()=>setPlaying(v=>!v)} disabled={progress>=1}>{playing?"Pause":"Play"}</button><input aria-label="Visualization position" type="range" min="0" max="1" step=".01" value={progress} onChange={e=>{setPlaying(false);setProgress(Number(e.target.value))}}/><select aria-label="Visualization speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></div>}
      </div>
      <div className="mp-rf-metrics"><span className="mp-rf-kicker">EVIDENCE TELEMETRY</span>{flow.metrics.length?<dl>{flow.metrics.map(m=><div key={m.label}><dt>{m.label}</dt><dd>{m.value.toLocaleString()}</dd></div>)}</dl>:<p>Metrics will appear when the research request returns.</p>}{flow.sources.length>0&&(onInspectSource?<div className="mp-rf-source-list" aria-label="Saved research captures"><h3>Saved captures ({flow.sources.length})</h3>{flow.sources.map((source,i)=><button type="button" key={source.sourceKey??i} disabled={!source.sourceKey} onClick={()=>{setPlaying(false);setProgress(1);onInspectSource(source)}} aria-pressed={!!source.sourceKey&&source.sourceKey===selectedSourceKey}><span className="mp-rf-source-number">{String(i+1).padStart(2,"0")}</span><span><strong>{source.label}</strong><small>{sourceCounts?.get(source.sourceKey??"")??0} linked records</small></span><ArrowRight size={13}/></button>)}</div>:<details><summary>Inspect source material ({flow.sources.length})</summary><ul>{flow.sources.slice(0,20).map((s,i)=><li key={i}>{s.url?.startsWith("https://")?<a href={s.url} target="_blank" rel="noopener noreferrer">{short(s.label,95)}</a>:short(s.label,95)}</li>)}</ul>{flow.sources.length>20&&<p>Open the profile evidence for all sources.</p>}</details>)}</div>
    </div>
    <footer className="mp-rf-footer"><p role="status">{flow.status}</p><div>{onShowPatterns&&<button type="button" onClick={onShowPatterns}>Patterns &amp; reflection <ArrowRight size={14}/></button>}{onShowGraph&&<button type="button" onClick={onShowGraph}>Continue to evidence graph <ArrowRight size={14}/></button>}{onTrail&&<button type="button" onClick={onTrail}>4D Life Trail</button>}{onBrain&&<button type="button" onClick={onBrain}><Brain size={15}/> Open 3D Brain <ArrowRight size={14}/></button>}{onEvidence&&<button type="button" onClick={onEvidence}>Evidence</button>}{onWorkspace&&<button type="button" onClick={onWorkspace}>Open Intelligence Workspace</button>}</div></footer>
    {!immersive&&!embedded&&<Dialog.Root open={full} onOpenChange={setFull}><Dialog.Portal><Dialog.Overlay className="mp-rf-full-overlay"/><Dialog.Content className="mp-rf-full-dialog"><Dialog.Title className="sr-only">Mindprint research flow</Dialog.Title><Dialog.Description className="sr-only">Full screen visualization of the selected profile and its saved sources.</Dialog.Description><ResearchFlowPanel flow={flow} immersive onTrail={onTrail?()=>{setFull(false);onTrail()}:undefined} onExit={()=>setFull(false)} onBrain={onBrain?()=>{setFull(false);onBrain()}:undefined} onEvidence={onEvidence?()=>{setFull(false);onEvidence()}:undefined} onWorkspace={onWorkspace?()=>{setFull(false);onWorkspace()}:undefined}/></Dialog.Content></Dialog.Portal></Dialog.Root>}
  </section>;
}

/** A reconstruction from current saved evidence, not recorded provider telemetry. */
export function SavedResearchFlowPanel({mp,onBrain,onEvidence,onWorkspace,onTrail}:{mp:Mindprint;onTrail?:()=>void;onBrain:()=>void;onEvidence?:()=>void;onWorkspace:()=>void}){
  const flow=useMemo(()=>savedResearchFlow(mp),[mp]);
  return <ResearchFlowPanel flow={flow} onTrail={onTrail} onBrain={onBrain} onEvidence={onEvidence} onWorkspace={onWorkspace}/>;
}

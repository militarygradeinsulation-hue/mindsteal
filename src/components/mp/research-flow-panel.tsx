import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ArrowRight, Brain, FileSearch, Minus, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import { savedResearchFlow, type ResearchFlow } from "@/lib/mindprint/research-flow";
import type { Mindprint } from "@/lib/mindprint/types";
import { DEFAULT_CAMERA, normalizeCamera, projectPoint } from "@/lib/mindprint/spatial-investigation";
import "./research-flow.css";

type Point = {x:number;y:number;z:number};
const ell=(x:number,y:number,z:number,cx:number,cy:number,cz:number,rx:number,ry:number,rz:number)=>
  (Math.hypot((x-cx)/rx,(y-cy)/ry,(z-cz)/rz)-1)*Math.min(rx,ry,rz);
const smoothMin=(a:number,b:number,k:number)=>{const h=Math.max(0,Math.min(1,.5+.5*(b-a)/k));return b*(1-h)+a*h-k*h*(1-h)};
// Adapted from the supplied particle-shell mockup. This is illustrative
// geometry, not anatomical mapping, identity recognition or measured activity.
function shell(x:number,y:number,z:number){
  const az=Math.abs(z);
  let c=ell(x,y,az,.42,.06,.31,.56,.46,.34);
  c=smoothMin(c,ell(x,y,az,-.15,.2,.34,.6,.46,.37),.12);
  c=smoothMin(c,ell(x,y,az,-.74,-.03,.28,.36,.34,.29),.12);
  c=smoothMin(c,ell(x,y,az,.06,-.33,.42,.5,.21,.22),.06);
  c=Math.max(c,.025-az);
  return Math.min(c,ell(x,y,az,-.58,-.47,.22,.3,.19,.27),ell(x,y,z,-.24,-.62,0,.13,.3,.13));
}
function particles(){
  let seed=21;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const points:{from:Point;to:Point;light:number}[]=[];
  for(let i=0;i<2100&&points.length<700;i++){
    let x=-1.15+2.2*rand(),y=-.95+1.8*rand(),z=-.85+1.7*rand();
    for(let j=0;j<5;j++){
      const d=shell(x,y,z);if(Math.abs(d)<.0015)break;
      const dx=shell(x+.002,y,z)-d,dy=shell(x,y+.002,z)-d,dz=shell(x,y,z+.002)-d;
      const l=Math.hypot(dx,dy,dz)||1;x-=d*dx/l;y-=d*dy/l;z-=d*dz/l;
    }
    if(Math.abs(shell(x,y,z))>.007)continue;
    const a=rand()*Math.PI*2,b=rand()*2-1,r=1.4+rand()*.8;
    const light=.45+.55*Math.sin(28*x+4*Math.sin(13*y+6*z))**2;
    points.push({from:{x:Math.cos(a)*Math.sqrt(1-b*b)*r,y:b*r,z:Math.sin(a)*Math.sqrt(1-b*b)*r},to:{x:x*1.42,y:y*1.42,z:z*1.42},light});
  }
  return points;
}
const stages=["Source intake","Review sources","Extract evidence","Save profile"] as const;
const short=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s;
type Props={flow:ResearchFlow;onBrain?:()=>void;onEvidence?:()=>void;onWorkspace?:()=>void};

export function ResearchFlowPanel({flow,onBrain,onEvidence,onWorkspace}:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [size,setSize]=useState({width:620,height:315});
  const [camera,setCamera]=useState(DEFAULT_CAMERA);
  const [motion,setMotion]=useState(false);
  const [progress,setProgress]=useState(1);
  const [speed,setSpeed]=useState(1);
  const [playing,setPlaying]=useState(false);
  const dots=useMemo(particles,[]);
  const drag=useRef<{id:number;x:number;y:number}|null>(null);
  const mapped=flow.mapped;
  useEffect(()=>{
    const m=matchMedia("(prefers-reduced-motion: reduce)");
    const apply=()=>{setMotion(!m.matches);if(m.matches){setPlaying(false);setProgress(1)}};
    apply();m.addEventListener("change",apply);return()=>m.removeEventListener("change",apply);
  },[]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const resize=()=>{const b=el.getBoundingClientRect();if(b.width&&b.height)setSize({width:Math.round(b.width),height:Math.round(b.height)})};
    resize();const observer=new ResizeObserver(resize);observer.observe(el);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{if(!e.deltaY)return;e.preventDefault();setCamera(c=>normalizeCamera({...c,zoom:c.zoom*Math.exp(-Math.max(-240,Math.min(240,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?240:1)))*.0018)}))};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[]);
  useEffect(()=>{setPlaying(false);setProgress(1);setCamera(DEFAULT_CAMERA)},[flow.name,flow.phase]);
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
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const c={...camera,zoom:camera.zoom*.89},center={x:w/2,y:h/2};
    const p=(v:Point)=>projectPoint(v,c,w,h);
    const u=mapped?progress*progress*(3-2*progress):0;
    const collecting=flow.phase==="searching"||flow.phase==="extracting"||flow.phase==="saving";
    const glow=ctx.createRadialGradient(center.x,center.y,1,center.x,center.y,Math.min(w,h)*.46);
    glow.addColorStop(0,"rgba(74,169,235,.19)");glow.addColorStop(.6,"rgba(205,115,67,.045)");glow.addColorStop(1,"transparent");
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    for(let ring=0;ring<3;ring++){
      const r=(1.75+ring*.27)*(1-u*.24),tilt=.25+ring*.85;
      ctx.beginPath();ctx.strokeStyle=ring===1?"#e5a072":"#79c9f5";ctx.globalAlpha=.15+ring*.035;
      for(let j=0;j<=96;j++){const a=j*Math.PI/48,q=p({x:Math.cos(a)*r,y:Math.sin(a)*r*Math.cos(tilt),z:Math.sin(a)*r*Math.sin(tilt)});j?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)}
      ctx.stroke();
    }
    const shown=flow.sources.slice(0,14);
    shown.forEach((source,i)=>{
      const y=1-2*(i+.5)/shown.length,a=i*2.39996,r=Math.sqrt(1-y*y),q=p({x:Math.cos(a)*r*2.15,y:y*2.15,z:Math.sin(a)*r*2.15});
      ctx.globalAlpha=.29+q.perspective*.12;ctx.strokeStyle="#73c9f6";ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(center.x,center.y);ctx.stroke();
      ctx.fillStyle="#b7e8ff";ctx.fillRect(q.x-2,q.y-2,4,4);
    });
    ctx.globalCompositeOperation="lighter";
    for(const dot of dots){
      const a=dot.from,b=dot.to;
      const q=p({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u});
      ctx.globalAlpha=(q.depth>0?.8:.28)*dot.light*(mapped?.9:collecting?.58:.33);
      ctx.fillStyle=dot.light>.79?"#c2edff":dot.light>.53?"#56bce8":"#e49a6b";
      const r=Math.max(.65,1.5*q.perspective);ctx.fillRect(q.x-r/2,q.y-r/2,r,r);
    }
    ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
    if(!mapped){ctx.beginPath();ctx.strokeStyle=collecting?"#74cffb":"#d29773";ctx.lineWidth=1.5;ctx.arc(center.x,center.y,13,0,Math.PI*2);ctx.stroke()}
  },[size,camera,progress,mapped,flow.phase,flow.sources,dots]);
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
  return <section className="mp-rf" data-phase={flow.phase} aria-label="Mindprint research sequence">
    <header className="mp-rf-head"><div><span className="mp-rf-kicker"><FileSearch size={13}/> MINDPRINT / RESEARCH FLOW</span><h2>{flow.name}</h2>{(flow.role||flow.company)&&<p>{[flow.role,flow.company].filter(Boolean).join(" · ")}</p>}</div><span className="mp-rf-status" data-phase={flow.phase}>{flow.phase==="saved"?"SAVED PROFILE":flow.phase==="limited"?"REVIEW REQUIRED":flow.phase==="review"?"RESULTS AVAILABLE":flow.phase.toUpperCase()}</span></header>
    <div className="mp-rf-grid">
      <div className="mp-rf-sequence"><span className="mp-rf-kicker">RESEARCH SEQUENCE</span><ol>{stages.map((stage,i)=><li key={stage} data-state={i<flow.completed?"complete":i===flow.completed?"current":"waiting"}><span>0{i+1}</span><div>{stage}<small>{i<flow.completed?flow.phase==="saved"?"Saved view":"Complete":i===flow.completed?flow.phase==="limited"?"Needs review":flow.phase==="review"?"Review available": "Current step":"Pending"}</small></div></li>)}</ol><p className="mp-rf-explain"><ShieldCheck size={15}/> Professional sources and traceable passages only. No biometric identity or clinical claims.</p></div>
      <div className="mp-rf-stage">
        <div className="mp-rf-stage-label">{mapped?"SAVED EVIDENCE NETWORK":"SOURCE INTAKE"}<small>Illustrative 3D field · not measured activity</small></div>
        <canvas ref={canvas} role="img" aria-label="Illustrative three-dimensional research field. Drag to orbit or use arrow keys. Scroll to zoom." tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={e=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();setCamera(c=>normalizeCamera({...c,yaw:c.yaw+(e.key==="ArrowLeft"?-.2:e.key==="ArrowRight"?.2:0),pitch:c.pitch+(e.key==="ArrowUp"?-.2:e.key==="ArrowDown"?.2:0)}))}}}/>
        <div className="mp-rf-camera"><button type="button" onClick={()=>zoom(.8)} aria-label="Research zoom out"><Minus size={14}/></button><span>{Math.round(camera.zoom*100)}%</span><button type="button" onClick={()=>zoom(1.25)} aria-label="Research zoom in"><Plus size={14}/></button><button type="button" onClick={()=>setCamera(DEFAULT_CAMERA)} aria-label="Reset research camera"><RotateCcw size={14}/></button></div>
        {mapped&&motion&&<div className="mp-rf-replay"><button type="button" onClick={()=>{setProgress(0);setPlaying(true)}}>Replay visualization</button><button type="button" onClick={()=>setPlaying(v=>!v)} disabled={progress>=1}>{playing?"Pause":"Play"}</button><input aria-label="Visualization position" type="range" min="0" max="1" step=".01" value={progress} onChange={e=>{setPlaying(false);setProgress(Number(e.target.value))}}/><select aria-label="Visualization speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></div>}
      </div>
      <div className="mp-rf-metrics"><span className="mp-rf-kicker">EVIDENCE TELEMETRY</span>{flow.metrics.length?<dl>{flow.metrics.map(m=><div key={m.label}><dt>{m.label}</dt><dd>{m.value.toLocaleString()}</dd></div>)}</dl>:<p>Metrics will appear when the research request returns.</p>}{flow.sources.length>0&&<details><summary>Inspect source material ({flow.sources.length})</summary><ul>{flow.sources.slice(0,20).map((s,i)=><li key={i}>{s.url?.startsWith("https://")?<a href={s.url} target="_blank" rel="noopener noreferrer">{short(s.label,95)}</a>:short(s.label,95)}</li>)}</ul>{flow.sources.length>20&&<p>Open the profile evidence for all sources.</p>}</details>}</div>
    </div>
    <footer className="mp-rf-footer"><p role="status">{flow.status}</p><div>{onBrain&&<button type="button" onClick={onBrain}><Brain size={15}/> Open 3D Brain <ArrowRight size={14}/></button>}{onEvidence&&<button type="button" onClick={onEvidence}>Evidence</button>}{onWorkspace&&<button type="button" onClick={onWorkspace}>Open Intelligence Workspace</button>}</div></footer>
  </section>;
}

/** A reconstruction from current saved evidence, not recorded provider telemetry. */
export function SavedResearchFlowPanel({mp,onBrain,onEvidence,onWorkspace}:{mp:Mindprint;onBrain:()=>void;onEvidence?:()=>void;onWorkspace:()=>void}){
  const flow=useMemo(()=>savedResearchFlow(mp),[mp]);
  return <ResearchFlowPanel flow={flow} onBrain={onBrain} onEvidence={onEvidence} onWorkspace={onWorkspace}/>;
}

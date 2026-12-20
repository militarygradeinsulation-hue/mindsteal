import {storyWorld} from "./story-world";
import {lazy,Suspense} from "react";
import { personalityColor } from "@/lib/mindprint/style-profile";
import type { Landmark } from "./memory-landscape";
import { PersonalityColor } from "./style-card";
import {innerWorld} from "./inner-world";
import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Orbit, ArrowUp, ArrowDown, RotateCcw, RotateCw } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { withRecoveredEvidence } from "@/lib/mindprint/extract";
import { buildLifeTrail, shorten } from "@/lib/mindprint/life-trail";
import { chartDate, dateLabel } from "@/lib/mindprint/date-reconstruction";
import type { TrailNote } from "@/lib/mindprint/trail-notes";
import type { atrium } from "./mind-atrium";
import type { mindWorld, Synapse } from "./mind-world";
import { godsEyeBrain } from "@/lib/mindprint/godseye-brain";
import "./mind-space.css";

const PortraitVisor=lazy(()=>import("./portrait-visor").then(m=>({default:m.PortraitVisor})));
type Props={mp:Mindprint;model:Model;notes?:TrailNote[]};
type RecordCard={sourceKey?:string;title:string;body:string;label:string;source:string;url?:string;quote?:string;date?:string;why?:string;signal?:string;accent?:string;question?:string;context?:string;decision?:string;outcome?:string;year?:number};
const titles=["Present","Origins","Thinking","Decisions","In practice","Possibilities","Inner World","Synapses"];
const SYN_COLOR:Record<string,string>={cortex:"#42e5ff",limbic:"#ff95b1",memory:"#8faaff",autopilot:"#c6afff",senses:"#9fdcff"};
const prompts=["What would justify a change of direction?","What would they test before committing resources?","Who would they want involved in this decision?"];
function collection({mp,model,notes}:Props){
  const trail=buildLifeTrail(mp,notes);
  const rows=trail.map(m=>({
    title:m.title,label:m.kind+" · "+dateLabel(m),date:chartDate(m),
    body:[m.detail,m.context,m.reason,m.outcome].filter(Boolean).join("\n\n"),
    sourceKey:m.sourceKey,source:m.source||m.origin,url:m.url,why:m.dateResolution?.reason,quote:m.dateResolution?.anchors?.[0]?.quote,
    context:m.context||undefined,decision:m.reason||undefined,outcome:m.outcome||undefined,
    year:(()=>{const y=/\b(19|20)\d\d\b/.exec(chartDate(m)||"");return y?+y[0]:undefined})()
  }));
  const saved=new Map(mp.sources.map(s=>[s.id,s]));
  const recovered=withRecoveredEvidence(mp),inner=innerWorld(recovered);
  const evidence=recovered.evidence.map(e=>({
    sourceKey:e.sourceId,label:e.category,title:shorten(e.rawExcerpt,62),body:e.rawExcerpt,source:saved.get(e.sourceId)?.name||e.sourceName,url:saved.get(e.sourceId)?.url
  }));
  const by=(categories:string[])=>evidence.filter(e=>categories.includes(e.label));
  const traits=(items:Model["thinkingInsights"])=>items.flatMap(t=>t.evidence.map(e=>({
    title:t.label,label:"Interpretation",body:t.explanation,quote:e.text,source:mp.sources.find(s=>s.url===e.sourceUrl)?.name||"Supporting passage",url:e.sourceUrl
  })));
  const thinking=[...traits(model.thinkingInsights),...rows.filter((_,i)=>trail[i].reason),...by(["strategic thinking","learning","attention","change orientation"])];
  const choices=[...traits(model.decisionInsights),...rows.filter(r=>r.label.startsWith("Decision")),...by(["decision","risk","buying signals"])];
  const practice=by(["execution","leadership","communication","language","relationship style","trust"]);
  const present:RecordCard[]=[...rows.filter((_,i)=>trail[i].dateResolution?.open),...by(["priorities"]),...evidence.map(e=>({...e,label:"Saved evidence · "+e.label}))];
  const unique=(items:RecordCard[])=>Array.from(new Map(items.map(r=>[r.body+"|"+(r.quote||""),r])).values());
  const anchors=unique([...choices,...thinking,...practice,...present,...rows]).filter(r=>r.source);
  const scenarios=anchors.map((r,i)=>({...r,label:"What if · Hypothetical",title:prompts[i%3],body:"Consider a new decision involving "+(mp.subject.company||mp.subject.name)+". Start with this record: "+r.title,quote:r.quote||r.body,why:"Explore possible outcomes based on this passage."}));
  const rooms:RecordCard[][]=[unique(present),rows,thinking,choices,practice,scenarios];
  const read=personalityColor(mp);
  const primary=read?.profile.color.hex??"#64d8ff";
  const secondary=read?.profile.color.secondary?.hex??(read?primary:"#adcaff");
  const stops:Landmark[]=[];
  const years=Array.from(new Set(rows.flatMap(r=>r.year?[r.year]:[]))).sort((a,b)=>a-b);
  const count=Math.min(8,years.length);
  for(let i=0;i<count;i++){
    const year=years[Math.round(i*(years.length-1)/Math.max(1,count-1))];
    const record=rows.findIndex(r=>r.year===year);
    stops.push({room:1,record,title:rows[record].title,year,weight:rows.filter(r=>r.year===year).length});
  }
  for(const room of [0,2,3,4]){
    const record=rooms[room].findIndex(r=>!!r.source && !!(r.quote||r.body));
    if(record>=0)stops.push({room,record,title:rooms[room][record].title,weight:rooms[room].length});
  }
  let seed=23;
  for(const ch of mp.id+stops.map(s=>s.title).join("|")+rooms.map(r=>r.length).join("/"))seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0;
  const colors=[primary,secondary,primary,secondary,primary,secondary];
  const portals=rooms.map((r,i)=>({title:titles[i],count:r.length,preview:r[0]?.title||"Awaiting evidence",color:colors[(i+seed)%6]}));
  const voice:RecordCard[]=(read?.examples??[]).map(q=>({
    title:shorten(q.text,66),label:"In their words",quote:q.text,body:"",source:q.host,url:q.url,
    sourceKey:q.sourceId,accent:secondary,signal:"Writing",question:"What does this wording emphasize?"
  }));
  rooms.push([...inner.cards,...voice]);
  voice.forEach((r,i)=>stops.push({room:6,record:inner.cards.length+i,title:r.title,weight:1}));
  if(!stops.length&&rows.length)stops.push({room:1,record:0,title:rows[0].title,weight:rows.length});

  const life=rows.map(r=>({title:r.title,date:r.date,year:r.year,url:r.url,source:r.source,accent:primary}));
  // The Omni View brain's synapses, placed inside the Mind World brain.
  let gev:ReturnType<typeof godsEyeBrain>|null=null;
  try{gev=godsEyeBrain(mp)}catch{gev=null}
  const nodes=(gev?.nodes??[]).filter(n=>n.id!=="core"&&n.id!=="intake");
  // "core" and "intake" are structural hubs, not browsable records — every
  // other synapse's first link to its source routes through one of them.
  // Keep these as gateways to linked evidence so those links render
  // instead of silently referencing a node that was never drawn.
  const hubs=(gev?.nodes??[]).filter(n=>n.id==="core"||n.id==="intake");
  const synapses:Synapse[]=[
    ...nodes.map(n=>({id:n.id,p:n.p,color:SYN_COLOR[n.g]??"#7fe9ff",title:n.title,year:n.contextOnly?undefined:n.year,url:n.url})),
    ...hubs.map(n=>({id:n.id,p:n.p,color:"#ffe9b8",title:n.title,year:n.contextOnly?undefined:n.year,url:n.url,hub:true as const})),
  ];
  rooms.push(nodes.map(n=>({title:n.title,label:n.code+" · "+n.category.toLowerCase(),body:n.read,quote:n.quote,source:n.source||"Saved source",url:n.url,sourceKey:n.sourceKey,date:n.contextOnly?undefined:n.dateLabel||String(n.year),year:n.contextOnly?undefined:n.year,accent:SYN_COLOR[n.g]})));
  const story=storyWorld(mp.id,[...recovered.evidence.map(e=>e.rawExcerpt),...rows.map(r=>r.title),...voice.map(r=>r.title)],primary,secondary);
  return {rooms,seed,portals,links:inner.links,life,extras:{landscape:{primary,secondary,stops,story},synapses,links:gev?.links??[]}};
}
export function MindSpace(props:Props){
  const [open,set]=useState(false);
  return <Dialog.Root open={open} onOpenChange={set}>
    <Dialog.Trigger className="mind-enter"><Orbit size={17}/>Mind Space</Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="mind-veil"/><Dialog.Content className="mind-room" aria-describedby={undefined}>
      {open&&<Visit {...props} key={props.mp.id}/>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>
}
function Visit({mp,model,notes}:Props){
  const data=useMemo(()=>collection({mp,model,notes}),[mp,model,notes]);
  const canvas=useRef<HTMLCanvasElement>(null),engine=useRef<ReturnType<typeof atrium>|ReturnType<typeof mindWorld>|null>(null);
  const [tour,play]=useState(false),[paused,pause]=useState(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
  const layer=useRef<HTMLDivElement>(null);
  const [inside,setInside]=useState(false),[peek,setPeek]=useState<number|null>(null);
  const entries=useMemo(()=>{
    const seen=new Set<string>();
    return [7,1,6,2,3,4,0].flatMap(room=>data.rooms[room].map((card,index)=>({room,index,card})))
      .sort((a,b)=>a.index-b.index).filter(({card})=>{
        const key=card.title+"|"+card.body;
        if(seen.has(key))return false;
        seen.add(key);return true;
      });
  },[data]);
  const cleanTitle=(s:string)=>s.replace(/\[([^\]]+)\]\([^)]*\)?/g,"$1").replace(/\[([^\]]+)\]\(.*$/,"$1").replace(/[*_#`]/g,"").trim();
  const current=peek===null?undefined:entries[peek], detail=current?.card;
  const nearby=current?entries.flatMap(({card},i)=>i!==peek&&((card.url&&card.url===current.card.url)||(card.sourceKey&&card.sourceKey===current.card.sourceKey))?[i]:[]).slice(0,4):[];
  useEffect(()=>{
    const e=engine.current;
    if(e&&"light" in e)e.light(peek,nearby);
  },[peek,data]);
  const sound=useRef<{ctx:AudioContext;gain:GainNode}|null>(null);
  const [audible,setAudible]=useState(false),[audioError,setAudioError]=useState(false);
  function toggleSound(){
    if(sound.current){
      const {ctx,gain}=sound.current;sound.current=null;
      gain.gain.setTargetAtTime(0,ctx.currentTime,.025);
      setTimeout(()=>void ctx.close(),150);setAudible(false);return;
    }
    try{
      const ctx=new AudioContext(),gain=ctx.createGain();
      sound.current={ctx,gain};gain.gain.value=0;gain.connect(ctx.destination);
      for(const hz of data.extras.landscape.story.chord){
        const tone=ctx.createOscillator();tone.frequency.value=hz;
        tone.connect(gain);tone.start();
      }
      void ctx.resume().catch(()=>{if(sound.current?.ctx===ctx){setAudioError(true);setAudible(false);sound.current=null;void ctx.close()}});
      setAudible(true);setAudioError(false);
    }catch{setAudioError(true)}
  }
  useEffect(()=>()=>{void sound.current?.ctx.close();sound.current=null},[]);
  useEffect(()=>{
    const mix=()=>{
      if(!sound.current)return;
      const {ctx,gain}=sound.current;
      gain.gain.setTargetAtTime(document.hidden||paused?0:inside ? .006 : .003,ctx.currentTime,.12);
    };
    mix();document.addEventListener("visibilitychange",mix);
    return ()=>document.removeEventListener("visibilitychange",mix);
  },[audible,paused,inside]);
  function inspect(index:number){
    setPeek(index);
    const a=sound.current;
    if(a&&!document.hidden){
      const t=a.ctx.currentTime,o=a.ctx.createOscillator(),g=a.ctx.createGain();
      const note=data.extras.landscape.story.chord[index%4];o.frequency.value=note*3;o.frequency.exponentialRampToValueAtTime(note*1.5,t+.24);
      g.gain.value=0;g.gain.linearRampToValueAtTime(.014,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.32);
      o.connect(g).connect(a.ctx.destination);o.start();o.stop(t+.34);
    }
  }
  const [viewer,setViewer]=useState<ReturnType<typeof mindWorld>|null>(null);
  const [face,setFace]=useState(!!mp.subject.photoUrl);
  const [canWalk,setCanWalk]=useState(false);
  const [zone,setZone]=useState(-1),[index,setIndex]=useState(0),[query,search]=useState("");

  const view=useRef({zone,paused,index,items:[] as RecordCard[]});
  const [unavailable,failed]=useState(false),[branch,choose]=useState("");
  const [signal,filter]=useState(""),[stream,run]=useState(false),[solid,surface]=useState(true);
  const [pin,pinTo]=useState<RecordCard>();
  const [span,setSpan]=useState<{min:number;max:number}|null>(null),[year,setYear]=useState<number|null>(null),[travel,setTravel]=useState(false);
  const timeTo=(y:number|null)=>{setFace(false);setYear(y);const e=engine.current;if(e&&"time" in e)e.time(y)};
  const {stops,primary,secondary,story}=data.extras.landscape;
  const [waypoint,locate]=useState(-1);
  const place=stops[waypoint];
  const sceneCard=place?data.rooms[place.room]?.[place.record]:undefined;
  function visit(n:number){
    const e=engine.current;
    if(!e||!("visit" in e)||!stops.length)return;
    const next=(n+stops.length)%stops.length;
    play(false);setTravel(false);timeTo(null);go(-1);locate(next);
    e.visit(next);canvas.current?.focus();
    const audio=sound.current;
    if(audio&&!paused&&!document.hidden){
      const {ctx,gain}=audio,t=ctx.currentTime,note=ctx.createOscillator(),env=ctx.createGain();
      note.frequency.value=story.chord[(next+stops[next].room)%4]*2;
      env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(1,t+.055);
      env.gain.exponentialRampToValueAtTime(.001,t+1.4/story.pace);
      note.connect(env).connect(gain);note.start(t);note.stop(t+2);
    }
  }
  const inner=zone===6;
  function go(i:number){setFace(false);locate(-1);if(i!==6)pinTo(undefined);run(false);filter("");setZone(i);setIndex(0);search("");choose("");engine.current?.focus(i)}
  useEffect(()=>{
    let gone=false;
    const el=canvas.current!;
    el.focus();
    const pick=(i:number,j?:number)=>{run(false);play(false);if(j===undefined){go(i);return}if(i!==view.current.zone){go(i);search("")}else if(i===7||i===1){search("");filter("")}setIndex(j)};
    // True 3D (WebGL) first; the 2D atrium is the fallback when WebGL is unavailable.
    import("./mind-world").then(({mindWorld})=>mindWorld(el,data.portals,data.seed,pick,data.life,data.extras,layer.current?{
      layer:layer.current,titles:entries.map(({card})=>cleanTitle(card.title)||card.label),
      active:value=>{if(!gone){setInside(value);setPeek(null)}},pick:inspect
    }:undefined))
      .catch(()=>import("./mind-atrium").then(({atrium})=>atrium(el,data.portals,data.seed,pick)))
      .then(eng=>{
      if(gone){eng.dispose();return}
      setViewer("portrait" in eng?eng:null);engine.current=eng;setCanWalk("walk" in eng);
      if("timeSpan" in eng)setSpan(eng.timeSpan());
      engine.current.focus(view.current.zone);
      engine.current.show(view.current.zone,view.current.items,view.current.index);
      engine.current.pause(view.current.paused);
      engine.current.surface(true);
    }).catch(()=>{if(!gone)failed(true)});
    return ()=>{gone=true;engine.current?.dispose();engine.current=null};
  },[data]);
  useEffect(()=>{viewer?.chapter(!!place&&zone<0&&!inside)},[viewer,place,zone,inside]);
  useEffect(()=>{engine.current?.pause(paused)},[paused]);
  // 4D: travel forward one year at a time along the Life Road.
  useEffect(()=>{
    if(!travel||!span)return;
    const id=setTimeout(()=>{const next=(year??span.min-1)+1;if(next>span.max||document.hidden){setTravel(false);return}timeTo(next)},year===null?50:1600);
    return ()=>clearTimeout(id);
  },[travel,year,span]);
  useEffect(()=>{
    if(!tour)return;
    const order=[1,0,2,3,4,5].filter(i=>data.rooms[i].length);
    const next=order[order.indexOf(zone)+1];
    const id=setTimeout(()=>{if(next===undefined||document.hidden)play(false);else go(next)},8500);
    return ()=>clearTimeout(id);
  },[tour,zone,data]);
  useEffect(()=>{engine.current?.surface(solid)},[solid,data]);
  const list=(data.rooms[zone]??[]).filter(r=>(!signal||r.signal===signal)&&[r.title,r.body,r.label,r.source,r.quote].join(" ").toLowerCase().includes(query.toLowerCase()));
  const item=list[index]||list[0];
  useEffect(()=>{
    view.current={zone,paused,index,items:list};
    engine.current?.show(zone,list,index);
  },[zone,index,query,data,paused,signal]);
  const links=useMemo(()=>inner&&item?.quote?data.links(item.quote):[],[data,item,inner]);
  useEffect(()=>{
    if(!stream||list.length<2)return;
    const id=setTimeout(()=>{if(document.hidden)run(false);else setIndex((index+1)%list.length)},10000);
    return ()=>clearTimeout(id);
  },[stream,index,list.length]);
  const read=inner&&item?.quote?data.rooms.slice(2,4).flat().find(r=>r.label==="Interpretation"&&r.quote?.trim()===item.quote?.trim()&&r.url===item.url):undefined;
  const related=item?data.rooms.slice(0,5).flatMap((rows,i)=>{
    if(i===zone||!item.source||item.source==="Private entry")return [];
    if(!item.url)return [];
    const j=rows.findIndex(r=>r.body!==item.body&&r.url===item.url);
    return j<0?[]:[{i,j,entry:rows[j]}];
  }):[];
  const future=item?data.rooms[5].findIndex(r=>r.source===item.source&&r.quote===(item.quote||item.body)):-1;
  const panel=useRef<HTMLElement>(null);
  useEffect(()=>{panel.current?.scrollTo(0,0);choose("")},[zone,index,query,signal]);
  const stick=useRef({x:0,y:0,frame:0});
  const stopWalk=()=>{cancelAnimationFrame(stick.current.frame);stick.current={x:0,y:0,frame:0}};
  useEffect(()=>{window.addEventListener("blur",stopWalk);return ()=>{window.removeEventListener("blur",stopWalk);stopWalk()}},[]);
  const move=(i:number)=>{run(false);play(false);setIndex(i)};
  return <>
    <header style={{borderBottomColor:primary,background:"linear-gradient(110deg,"+primary+"30,transparent 45%,"+secondary+"19)"}}><div><small>MIND SPACE　 /　 PRIVATE PROFILE</small><Dialog.Title>{mp.subject.name}</Dialog.Title><PersonalityColor mp={mp} compact/></div>
      {mp.subject.photoUrl&&viewer&&<button aria-pressed={face} onClick={()=>{go(-1);play(false);setTravel(false);setFace(!face)}}>3D face</button>}
      {canWalk&&!!stops.length&&<button style={{borderColor:primary,boxShadow:"0 0 16px "+primary+"36"}} aria-pressed={!!place} onClick={()=>visit(Math.max(0,waypoint))}>Walk their world</button>}
      <button aria-pressed={audible} onClick={toggleSound}>{audioError?"Retry sound":audible?"Mute":"Sound on"}</button>
      <button onClick={()=>{timeTo(null);play(false);setTravel(false);go(-1);const e=engine.current;if(e&&"fly" in e){pause(false);e.pause(false);e.fly()}canvas.current?.focus()}}>Fly in</button>
      <button className="mind-inner" aria-pressed={inner} onClick={()=>{play(false);go(6)}}>Inner World</button>
      <button aria-pressed={zone===7} disabled={!data.rooms[7]?.length} onClick={()=>{play(false);go(7)}}>Synapses</button>
      <button onClick={()=>{surface(!solid)}}>{solid?"Network":"Anatomy"}</button>
      <button onClick={()=>{run(false);pause(!paused)}}>{paused?"Motion on":"Pause motion"}</button>
      <Dialog.Close aria-label="Leave Mind Space"><X size={18}/></Dialog.Close>
    </header>
    <div className="mind-world">
      <canvas ref={canvas} tabIndex={0} aria-label="Drag to turn. Scroll, touchpad or WASD to walk. Right-drag or two fingers to pan. Select a gallery or the brain."/>
      {face&&viewer&&mp.subject.photoUrl&&<Suspense fallback={null}>
        <PortraitVisor src={mp.subject.photoUrl} world={viewer} skip={()=>{if(stops.length)visit(0);else {go(-1);viewer.enter()}}} enter={()=>{
          setFace(false);pause(false);viewer.pause(false);
          if(matchMedia("(prefers-reduced-motion: reduce)").matches)viewer.enter();else viewer.fly();
          canvas.current?.focus();
        }}/>
      </Suspense>}
      <div className="mind-anchors" ref={layer}/>
      {inside&&current&&detail&&<section key={peek} className="mind-peek" aria-live="polite" style={{borderColor:detail.accent||"#74dfd0"}}>
        <button aria-label="Close detail" style={{float:"right"}} onClick={()=>{setPeek(null);canvas.current?.focus()}}>×</button>
        <small>{mp.subject.name} · {detail.label} {detail.date&&detail.date!=="undefined"?detail.date:""}</small>
        <h3>{cleanTitle(detail.title)}</h3>
        {detail.body!==detail.title&&<p>{detail.body}</p>}
        {detail.quote&&detail.quote!==detail.body&&<blockquote>{detail.quote}</blockquote>}
        {detail.url&&/^https?:\/\//i.test(detail.url)?<a href={detail.url} target="_blank" rel="noreferrer">{detail.source} ↗</a>:<p>{detail.source}</p>}
        {!!nearby.length&&<section><small>Same source</small>{nearby.map(i=><button type="button" key={i} style={{display:"block",width:"100%",textAlign:"left",marginTop:6}} onClick={()=>inspect(i)}>{shorten(cleanTitle(entries[i].card.title),68)}</button>)}</section>}
        <div><button onClick={()=>inspect(((peek??0)+1)%entries.length)}>Next signal</button>
        <button onClick={()=>{go(current.room);setIndex(current.index)}}>Open record ↗</button></div>
      </section>}
      {unavailable&&<p>3D unavailable. Select a gallery below to explore the records.</p>}
      <style>{`
        .mind-stick{display:none!important}
        @media(pointer:coarse){
          .mind-world:has(.mind-stick) .mind-pad{display:none}
          .mind-room .mind-stick{display:grid!important;position:absolute;left:16px;bottom:66px;z-index:5;width:86px;height:86px;border-radius:50%;touch-action:none;user-select:none;background:radial-gradient(circle,#578fa944,#06101bb0);border:1px solid #9deaff77;place-items:center;padding:0}
          .mind-stick span{font-size:10px;pointer-events:none;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:#143345;border:1px solid #b7efff;color:white}
        }`}</style>
      {canWalk&&<button className="mind-stick" aria-label="Drag to walk. Drag the scene to look. Pinch to travel." onPointerDown={e=>{
        e.preventDefault();stopWalk();play(false);setTravel(false);
        const pad=e.currentTarget;pad.setPointerCapture(e.pointerId);
        let last=performance.now();
        const tick=(now:number)=>{
          const dt=Math.min(.05,(now-last)/1000);last=now;
          const eng=engine.current,axis=stick.current;
          if(eng&&"walk" in eng)eng.walk(-axis.y*dt*5,axis.x*dt*5);
          axis.frame=requestAnimationFrame(tick);
        };
        stick.current.frame=requestAnimationFrame(tick);
      }} onPointerMove={e=>{
        const pad=e.currentTarget;if(!pad.hasPointerCapture(e.pointerId))return;
        const box=pad.getBoundingClientRect(),x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
        const length=Math.max(32,Math.hypot(x,y));stick.current.x=x/length;stick.current.y=y/length;
        (pad.firstElementChild as HTMLElement).style.transform="translate("+x/length*24+"px,"+y/length*24+"px)";
      }} onLostPointerCapture={e=>{stopWalk();(e.currentTarget.firstElementChild as HTMLElement).style.transform=""}}><span>Walk</span></button>}
      <div className="mind-pad">{([["arrowleft","Turn left",RotateCcw],["w","Walk forward",ArrowUp],["s","Walk back",ArrowDown],["arrowright","Turn right",RotateCw]] as const).map(([k,label,Icon])=><button key={k} aria-label={label} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);play(false);engine.current?.hold(k)}} onLostPointerCapture={()=>engine.current?.release()} onKeyDown={e=>{if(e.key==="Enter"||e.key===" ")engine.current?.hold(k)}} onKeyUp={()=>engine.current?.release()} onBlur={()=>engine.current?.release()}><Icon size={17}/></button>)}</div>
      {span&&<div className="mind-time" role="group" aria-label="Travel through time">
        <button aria-label={travel?"Stop time travel":"Travel through time"} onClick={()=>{if(travel)setTravel(false);else{if(year!==null&&year>=span.max)timeTo(span.min);setTravel(true)}}}>{travel?"Ⅱ":"▶"}</button>
        <input type="range" aria-label="Year" min={span.min} max={span.max} step={1} value={year??span.max} onChange={e=>{setTravel(false);timeTo(+e.target.value)}}/>
        <output>{year??"All time"}</output>
        {year!==null&&<button onClick={()=>{setTravel(false);timeTo(null)}}>All time</button>}
      </div>}
      {inside&&<div className="mind-invite">
        <small>DRAG TO LOOK　 /　 TAP A LIGHT TO EXPLORE</small>
        <div>{entries.length>0&&<button onClick={()=>inspect(((peek??-1)+1)%entries.length)}>Explore</button>} <button onClick={()=>{const e=engine.current;if(canWalk&&stops.length)visit(0);else if(e&&"enter" in e)e.enter()}}>Enter Mind Space →</button></div>
      </div>}
      {!inside&&zone<0&&place&&sceneCard&&<section className="mind-chapter" style={{borderColor:primary}} aria-live="polite">
        <small style={{color:"#fff"}}>{story.name} · {place.year??(place.room===6?"In their words":titles[place.room])} · {waypoint+1}/{stops.length}</small>
        <p>{place.room===6?"“"+shorten(sceneCard.quote||"",200)+"”":shorten(sceneCard.title,110)}</p>
        <div><button aria-label="Previous landmark" onClick={()=>visit(waypoint-1)}>←</button>
        <button onClick={()=>{go(place.room);setIndex(place.record)}}>View evidence</button>
        <button aria-label="Next landmark" onClick={()=>visit(waypoint+1)}>→</button>
        <button aria-label="Leave first-person walk" onClick={()=>go(-1)}>×</button></div>
      </section>}
      {!inside&&zone<0&&!place&&<div className="mind-invite"><small>DRAG TO LOOK　 /　 SCROLL OR WASD TO WALK　 /　 RIGHT-DRAG TO PAN</small><button disabled={!data.rooms.some(r=>r.length)} onClick={()=>{go([1,0,2,3,4,5].find(i=>data.rooms[i].length)??0);play(true)}}>Take the guided tour　→</button></div>}
    </div>
    {zone>=0&&<aside ref={panel} style={{borderColor:item?.accent||data.portals[zone]?.color||"#9bddff"}} onPointerDown={()=>play(false)}>
      <button className="mind-back" onClick={()=>{play(false);go(-1)}}>↩ Atrium</button>
      <small>0{zone+1}　 /　 {titles[zone]}</small>
      {tour&&<button onClick={()=>play(false)}>Stop tour</button>}
      {inner&&<div className="mind-modes">
        <button aria-pressed={!signal} onClick={()=>{filter("");move(0)}}>All</button>
        {Array.from(new Set(data.rooms[6].map(c=>c.signal))).map(v=><button key={v} aria-pressed={signal===v} onClick={()=>{filter(v||"");move(0)}}>{v}</button>)}
        {list.length>1&&<button onClick={()=>run(!stream)}>{stream?"Ⅱ Hold":"▶ Replay"}</button>}
      </div>}
      <input aria-label="Search gallery" placeholder="Find a topic, source or year" value={query} onChange={e=>{search(e.target.value);move(0)}}/>
      {item?<article>
        <div className="mind-step"><button disabled={!index} onClick={()=>move(index-1)}>← Previous</button><span>{index+1} / {list.length}</span><button disabled={index+1>=list.length} onClick={()=>move(index+1)}>Next →</button></div>
        <small>{item.label}</small>
        <h3>{item.question||item.title}</h3>
        {item.body!==item.title&&<p>{item.body}</p>}
        {item.quote&&<blockquote>{item.quote}</blockquote>}
        {item.why&&<p>{item.why}</p>}
        {item.url&&/^https?:\/\//i.test(item.url)?<a href={item.url} target="_blank" rel="noreferrer">{item.source} ↗</a>:<p>{item.source}</p>}
        {read&&<section><small>Mindprint interpretation · {read.title}</small><p>{read.body}</p></section>}
        {inner&&<section>
          <button onClick={()=>{run(false);pinTo(pin?undefined:item)}}>{pin?"Release passage":"Pin this passage to compare"}</button>
          {pin&&pin!==item&&<div className="mind-pair" style={{borderColor:pin.accent}}>
            <small>{pin.label} / {pin.source}</small><p>{pin.quote}</p>
            {pin.why&&<p>{pin.why}</p>}
            <strong>{pin.signal==="Doubt"||item.signal==="Doubt"?"Does the other passage address this concern?":pin.signal==="Choice"&&item.signal==="Choice"?"Did the reason for acting change?":"Where do these perspectives agree or pull apart?"}</strong>
          </div>}
        </section>}
        {!!links.length&&<section><small>Possible connections · Shared words</small>
          {links.map(l=><button key={l.index} onClick={()=>{go(6);move(l.index)}}>{l.terms} → {shorten(l.q.text,75)}</button>)}
        </section>}
        {zone!==5&&future>=0&&<button onClick={()=>{
          const j=future;
          if(j>=0){play(false);go(5);setIndex(j)}
        }}>Explore a possible future →</button>}
        {!!related.length&&<section><small>Follow this source</small>{related.map(({i,j,entry})=><button key={i} onClick={()=>{play(false);go(i);setIndex(j)}}>{titles[i]}　/　{shorten(entry.title,44)} →</button>)}</section>}
        {zone===5&&<section><small>EXPLORE A POSSIBLE RESPONSE</small>
          {["Test it first","Bring in the team","Challenge the idea"].map(b=><button key={b} aria-pressed={branch===b} onClick={()=>choose(b)}>{b}</button>)}
          {branch&&<p>{branch==="Test it first"?"What small experiment could confirm or disprove this?":branch==="Bring in the team"?"Whose experience would change the decision?":"Which assumption in the passage might no longer hold?"}</p>}
        </section>}
        {list.length>1&&<section><small>EXPLORE THIS GALLERY</small>{list.map((row,i)=><button key={i} aria-pressed={i===index} onClick={()=>move(i)}>{row.date||row.label}　{shorten(row.title,54)}</button>)}</section>}
      </article>:<p>{query?"No matching records.":"No supporting records in this gallery yet."}</p>}
    </aside>}
    <nav aria-label="Mind Space galleries">{data.portals.map((v,i)=><button key={v.title} aria-pressed={zone===i} onClick={()=>{play(false);go(i)}} style={{borderTopColor:v.color}}>{v.title} <b>{v.count}</b></button>)}</nav>
    <footer>{zone===7?"Omni View synapses · Each one quotes a saved source · Regions are a map, not measured brain activity":inner?"Evidence replay · Color shows language cues, not current feelings or measured brain activity":"Illustrative model · Present shows saved evidence · Possibilities are questions, not forecasts"}</footer>
  </>
}

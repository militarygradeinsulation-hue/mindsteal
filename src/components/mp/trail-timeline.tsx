import { useEffect,useLayoutEffect,useMemo,useRef,useState } from "react";
import { Minus,Plus,RotateCcw,GitBranch,ArrowRight,Focus } from "lucide-react";
import { chartDate,dateLabel } from "@/lib/mindprint/date-reconstruction";
import { palette,type Moment } from "@/lib/mindprint/life-trail";
import { timelineGroups,timelineYear,anchoredTimelineScroll,type EventBranch } from "@/lib/mindprint/trail-branches";

type Props={rows:Moment[];selected?:Moment;branches:EventBranch[];onSelect:(m:Moment)=>void};
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

export function TrailTimeline({rows,selected,branches,onSelect}:Props){
  const groups=useMemo(()=>timelineGroups(rows).flatMap(g=>g.year!=="Undated"?[g]:g.events.map((m,i)=>({year:"Review "+(i+1),events:[m]}))),[rows]);
  const yearOf=(m?:Moment)=>groups.find(g=>g.events.some(r=>r.id===m?.id))?.year||"";
  const [year,setYear]=useState(yearOf(selected));
  const [zoom,setZoom]=useState(1);
  const [width,setWidth]=useState(720);
  const scroller=useRef<HTMLDivElement>(null);
  const position=useRef<{scroll:number;anchor:number;width:number}|null>(null);
  const zoomRef=useRef(zoom);zoomRef.current=zoom;
  const drag=useRef<{id:number;x:number;left:number;moved:boolean}|null>(null);
  const [branchFilter,setBranchFilter]=useState("All");
  const geometry=useMemo(()=>{
    let x=70;
    const positions=groups.map((g,i)=>{
      if(i){const before=timelineYear(groups[i-1].year),now=timelineYear(g.year);
        x+=Math.max(124,(before!==null&&now!==null?now-before:1)*42);}
      return x;
    });
    return {positions,base:Math.max(320,x+70)};
  },[groups]);
  const world=Math.max(width,geometry.base)*zoom;
  const current=groups.find(g=>g.year===yearOf(selected))??groups.find(g=>g.year===year)??groups[0];
  useEffect(()=>{setYear(yearOf(selected));setBranchFilter("All")},[selected?.id]);
  useEffect(()=>{
    const el=scroller.current;if(!el)return;
    const resize=()=>setWidth(Math.max(1,el.clientWidth));
    resize();const ro=new ResizeObserver(resize);ro.observe(el);return()=>ro.disconnect();
  },[]);
  const zoomAt=(factor:number,anchor:number)=>{
    const el=scroller.current;if(!el)return;
    const prior=zoomRef.current,next=clamp(prior*factor,.65,8);
    if(prior===next)return;
    position.current={scroll:el.scrollLeft,anchor,width:el.scrollWidth};
    zoomRef.current=next;setZoom(next);
  };
  const zoomAtRef=useRef(zoomAt);zoomAtRef.current=zoomAt;
  useEffect(()=>{
    const el=scroller.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{
      if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();el.scrollLeft+=e.deltaX||e.deltaY;return;}
      if(!e.deltaY)return;e.preventDefault();
      const a=e.clientX-el.getBoundingClientRect().left;
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientWidth:1);
      zoomAtRef.current(Math.exp(-clamp(delta,-240,240)*.0025),a);
    };
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[]);
  useLayoutEffect(()=>{
    const el=scroller.current,p=position.current;
    if(el&&p){el.scrollLeft=anchoredTimelineScroll(p.scroll,p.anchor,p.width,el.scrollWidth);position.current=null;}
  },[world]);
  const focus=()=>{
    const el=scroller.current,i=groups.findIndex(g=>g.year===yearOf(selected));
    if(el&&i>=0)el.scrollLeft=Math.max(0,geometry.positions[i]/geometry.base*world-el.clientWidth/2);
  };
  useEffect(()=>{focus()},[selected?.id,groups]);
  const pickYear=(g:typeof groups[number])=>{
    setYear(g.year);if(!g.events.some(m=>m.id===selected?.id))onSelect(g.events[0]);
  };
  const types=Array.from(new Set(branches.map(b=>b.kind)));
  const visibleBranches=branches.filter(b=>branchFilter==="All"||b.kind===branchFilter);
  return <section className="lt-timeline" aria-label="Interactive event timeline">
    <div className="lt-timeline-toolbar"><div><b>CHRONOLOGY / EVENT BRANCHES</b><small>Scroll to zoom · Shift + scroll or drag to pan · Click a year to expand</small></div>
      <div className="lt-row"><button aria-label="Zoom timeline out" onClick={()=>zoomAt(.8,width/2)}><Minus size={14}/></button><output aria-label="Timeline zoom">{Math.round(zoom*100)}%</output><button aria-label="Zoom timeline in" onClick={()=>zoomAt(1.25,width/2)}><Plus size={14}/></button><button aria-label="Focus selected event" onClick={focus}><Focus size={14}/></button><button aria-label="Reset timeline zoom" onClick={()=>zoomAt(1/zoom,width/2)}><RotateCcw size={14}/></button></div>
    </div>
    <div className="lt-time-scroll" ref={scroller} tabIndex={0} aria-label="Scrollable timeline"
      onPointerDown={e=>{if(e.pointerType==="touch"||e.button!==0||(e.target as Element).closest("button"))return;drag.current={id:e.pointerId,x:e.clientX,left:e.currentTarget.scrollLeft,moved:false};}}
      onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;const dx=e.clientX-d.x;if(Math.abs(dx)<4&&!d.moved)return;d.moved=true;if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.scrollLeft=d.left-dx;}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
      <div className="lt-time-world" style={{width:world}}>
        <div className="lt-time-axis"/>
        {groups.map((g,i)=>{
          const active=current?.year===g.year;
          const left=geometry.positions[i]/geometry.base*world;
          return <div className="lt-time-group" key={g.year} style={{left}} data-active={active}>
            <button type="button" className="lt-time-year" aria-label={"Expand "+g.year+" timeline"} aria-expanded={active} onClick={()=>pickYear(g)}><strong>{g.year}</strong><small>{g.events.length} event{g.events.length===1?"":"s"}{g.events.some(m=>!m.date&&m.dateResolution?.year)?" · linked":""}</small></button>
            <i className="lt-time-stem"/>
            <div className="lt-time-marker" style={{background:palette[g.events[0].kind]}}/>
            <div className="lt-time-types">{Object.entries(palette).filter(([k])=>g.events.some(m=>m.kind===k)).map(([k,c])=><i key={k} style={{background:c}} title={k}/>)}</div>
            <span className="lt-time-branch-indicator" title={g.events[0].title}>{g.events[0].title}</span>
          </div>;
        })}
      </div>
    </div>
    {current&&<div className="lt-time-detail">
      <div className="lt-time-section"><h3><GitBranch size={14}/> {current.year} / {current.events.length} event{current.events.length===1?"":"s"}</h3>
        <div className="lt-time-cards">{current.events.map(m=><button type="button" key={m.id} aria-pressed={selected?.id===m.id} style={{"--tone":palette[m.kind]} as React.CSSProperties} onClick={()=>onSelect(m)}>
          <small>{dateLabel(m)} · {m.kind}</small><strong>{m.title}</strong><span>{m.detail}</span><em>Inspect event <ArrowRight size={12}/></em>
        </button>)}</div>
      </div>
      {selected&&branches.length>0&&<details className="lt-time-section"><summary>Connected records ({branches.length})</summary>
        <p>Expand a branch to inspect its complete event record. Connections are classified by their actual basis, not assumed causation.</p>
        {!!branches.length&&<><div className="lt-branch-filters">{["All",...types].map(t=><button key={t} aria-pressed={branchFilter===t} onClick={()=>setBranchFilter(t)}>{t} ({t==="All"?branches.length:branches.filter(b=>b.kind===t).length})</button>)}</div><div className="lt-time-cards">{visibleBranches.map(b=><button type="button" key={b.moment.id} style={{"--tone":palette[b.moment.kind]} as React.CSSProperties} onClick={()=>onSelect(b.moment)}><small>{b.kind} · {dateLabel(b.moment)}</small><strong>{b.moment.title}</strong><span>{b.explanation}</span><em>Follow branch <ArrowRight size={12}/></em></button>)}</div></>}
      </details>}
    </div>}
  </section>;
}

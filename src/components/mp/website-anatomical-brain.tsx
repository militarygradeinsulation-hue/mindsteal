import {Component,lazy,Suspense,useEffect,useMemo,useState,type ReactNode} from "react";
import {Activity,Search,ChevronLeft,ChevronRight} from "lucide-react";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import type {buildWebsiteBrainGraph} from "@/lib/mindprint/website-brain-graph";
import type {BrainVisualStyle} from "@/lib/mindprint/brain-network/types";
import {websiteAnatomicalProfile} from "@/lib/mindprint/website-anatomical-brain";

const BrainCanvas=lazy(()=>import("./brain-network/BrainCanvas").then(m=>({default:m.BrainCanvas})));
type Graph=ReturnType<typeof buildWebsiteBrainGraph>;
const control="inline-flex min-h-10 items-center gap-2 rounded-md border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10";
class GraphicsBoundary extends Component<{children:ReactNode;onFailure:()=>void},{failed:boolean}>{
  override state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  override componentDidCatch(){this.props.onFailure();}
  override render(){return this.state.failed?<p className="p-4 text-sm text-white/75" role="status">Switching to the evidence map because the anatomical renderer is unavailable.</p>:this.props.children;}
}

export function WebsiteAnatomicalBrain({report,graph,selectedId,onSelect,rotate,reset,onFallback,detail}:{
  report:BrainCodeReport;graph:Graph;selectedId?:string;onSelect:(id:string)=>void;rotate:boolean;reset:number;onFallback:()=>void;detail?:ReactNode;
}){
  const [heatmap,setHeatmap]=useState(true);
  const [style,setStyle]=useState<BrainVisualStyle>("bw-stencil");
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const [reduced,setReduced]=useState(false);
  const [ready,setReady]=useState<boolean|null>(null);
  useEffect(()=>{
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>setReduced(preference.matches);
    update();preference.addEventListener("change",update);
    let available=false;
    try{
      const canvas=document.createElement("canvas");
      const gl=canvas.getContext("webgl2");
      available=!!gl;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }catch{available=false;}
    setReady(available);
    if(!available)onFallback();
    return()=>preference.removeEventListener("change",update);
  // One graphics capability check per mounted renderer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const base=useMemo(()=>websiteAnatomicalProfile(report,graph),[report,graph]);
  const profile=useMemo(()=>base.nodes.some(n=>n.id===selectedId)?base:websiteAnatomicalProfile(report,graph,selectedId),[base,report,graph,selectedId]);
  const selected=profile.nodes.find(n=>n.id===selectedId)??null;
  const filtered=useMemo(()=>[...graph.records.values()].filter(r=>!query.trim()||(r.title+" "+r.category+" "+r.text).toLowerCase().includes(query.trim().toLowerCase())),[graph,query]);
  const pageSize=24;
  const last=Math.max(0,Math.ceil(filtered.length/pageSize)-1);
  const current=Math.min(page,last);
  return <div className="min-w-0 bg-[#030304]">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 p-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Anatomical brain style">
        {([["bw-stencil","White wireframe"],["adobe-glow","Warm glow"],["light-stencil","Light stencil"]] as const).map(([id,label])=><button key={id} type="button" onClick={()=>setStyle(id)} aria-pressed={style===id} className={control+(style===id?" !border-[#e0ad85] !text-[#f0bb95]":"")}>{label}</button>)}
      </div>
      <button className={control} type="button" aria-pressed={heatmap} onClick={()=>setHeatmap(v=>!v)}><Activity size={15}/>Evidence density {heatmap?"on":"off"}</button>
    </div>
    <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(260px,32%)]">
      <div className="relative min-w-0" aria-label="Anatomical wireframe brain">
        <div className="h-[clamp(440px,66dvh,800px)] min-w-0 sm:h-[clamp(500px,70dvh,820px)]">
          {ready===true?<GraphicsBoundary onFailure={onFallback}><Suspense fallback={<div className="grid h-full place-items-center p-5 text-white/75" role="status">Loading anatomical brain…</div>}>
            <BrainCanvas profile={profile} selectedNode={selected} onSelectNode={n=>{if(n)onSelect(n.id)}} activeCategory="All patterns" autoRotate={rotate&&!reduced} visualStyle={style} resetCameraTrigger={reset} heatmapMode={heatmap} onToggleHeatmap={()=>setHeatmap(v=>!v)} reducedMotion={reduced} fitViewport/>
          </Suspense></GraphicsBoundary>:<div className="grid h-full place-items-center p-5 text-white/75" role="status">{ready===null?"Checking graphics support…":"The evidence map is available on this device."}</div>}
        </div>
        <p className="border-t border-white/15 p-3 text-xs leading-relaxed text-white/65">Drag to orbit · right-drag or two-finger drag to pan · scroll or pinch to zoom · select a label or record. {profile.nodes.length} of {graph.nodes.length} records in this spatial view. All records remain accessible below.</p>
      </div>
      <div className="min-w-0 border-white/15 lg:border-l lg:max-h-[820px] lg:overflow-y-auto">{detail}</div>
    </div>
    <section className="border-t border-white/15 p-3 sm:p-4" aria-label="Anatomical brain record directory">
      <h4 className="font-semibold text-white">Explore all records</h4>
      <label className="mt-3 flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-white/75"><Search size={16}/><input aria-label="Search anatomical brain records" className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Search the evidence" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{filtered.slice(current*pageSize,(current+1)*pageSize).map(r=><button key={r.id} type="button" aria-pressed={r.id===selectedId} onClick={()=>onSelect(r.id)} className={"min-w-0 rounded-md border p-3 text-left text-xs leading-relaxed "+(r.id===selectedId?"border-[#e0ad85] bg-[#392a20] text-white":"border-white/15 bg-[#101821] text-white/80")}><span className="block text-[#f0bb95]">{r.category}</span><span className="mt-1 block break-words">{r.title}</span></button>)}</div>
      {!filtered.length&&<p className="mt-3 text-sm text-white/70">No matching records.</p>}
      {filtered.length>pageSize&&<div className="mt-3 flex items-center justify-between gap-2"><button type="button" className={control} disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={14}/>Previous</button><span className="text-xs text-white/70">Page {current+1} of {last+1}</span><button type="button" className={control} disabled={current===last} onClick={()=>setPage(current+1)}>Next<ChevronRight size={14}/></button></div>}
    </section>
  </div>;
}

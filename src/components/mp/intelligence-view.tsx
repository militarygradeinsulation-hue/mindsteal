import { PersonalityColor } from "./style-card";
import { presets,sceneQuestion,yearBands } from "@/lib/mindprint/scene-layout";
import { WorkspaceNetworkLauncher } from "./workspace-network";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { select, zoom, zoomIdentity, type ZoomBehavior } from "d3";
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Crosshair, ExternalLink, Layers3, Maximize2, Minus, Pause, Play, Plus, Radar, RotateCcw, Save, Search, X } from "lucide-react";
import type { Mindprint, CompanyGoldenReport } from "@/lib/mindprint/types";
import type { WorkspaceAction } from "@/lib/mindprint/intent-workspace";
import { LAYERS, SCENE_PAGE_SIZE, buildIntelligenceScene, defaultSceneFilter, filterScene, layerRecords, layoutScene, parseSceneCommand, relatedSceneRecords, validateSavedView, type LayerId, type SceneFilter, type SceneRecord, type SceneNode } from "@/lib/mindprint/intelligence-view";
import { SpatialIntelligenceCanvas, type SpatialMemory } from "./spatial-intelligence-canvas";
import { traceSourcePath } from "@/lib/mindprint/spatial-investigation";
import { ResearchFlowPanel } from "./research-flow-panel";
import { savedResearchFlow, type FlowSource } from "@/lib/mindprint/research-flow";
import { sourceForFlow, sourceRecordCount, retainIntelligenceBrain, type IntelligenceBrainSnapshot, captureDocument } from "@/lib/mindprint/research-intelligence";
import { EvidenceBrain,INITIAL_BRAIN_POSE } from "./evidence-brain";
import { CogMaintenancePanel } from "./cog-maintenance-panel";
import { MemoryRecallPanel } from "./memory-recall-panel";
import { PatternReflectionPanel } from "./pattern-reflection-panel";
import type { TrailNote } from "@/lib/mindprint/trail-notes";
import { languageMarkers,PATTERNS } from "@/lib/mindprint/reasoning-patterns";
import { inferLabel, inferLayers, unitFromBank, type InferLayer, type InferUnit } from "@/lib/mindprint/omni-infer";
import { quoteBank } from "@/lib/mindprint/omni-coverage";
import "./intelligence-view.css";

type ViewMode = "research"|"spatial"|"map"|"brain"|"patterns"|"memory"|"cog";
type Props = {mp:Mindprint;patternRequest?:number;notes?:TrailNote[];onSelfConversation?:(prompt?:string)=>void;onRemoveReflection?:(id:string)=>void;profileEntry?:boolean;onTrail?:()=>void;initialMode?:ViewMode;linkedReports:readonly {report:CompanyGoldenReport;workspaceName?:string}[];onAction:(action:WorkspaceAction,draft?:string)=>boolean;openRequest?:number};
const provenanceLabel:Record<SceneRecord["provenance"],string> = {"source-traceable":"Source-traceable record","user-supplied":"User-supplied record","linked business record":"Company record, not personal evidence","review prompt":"Investigation prompt, not a finding","synthetic demo":"Synthetic demonstration"};
const storageKey=(id:string)=>"mindprint:intelligence-view:v1:"+id;

function wrappedLabel(value:string,max:number){
  const text=value.replace(/\s+/g," ").trim();
  if(text.length<=max)return [text];
  const split=text.lastIndexOf(" ",max);
  const cut=split>max/2?split:max;
  const rest=text.slice(cut).trim();
  return [text.slice(0,cut),rest.length>max?rest.slice(0,max-1)+"…":rest];
}

function SceneCanvas({records,filter,page,selectedId,fitToken,onLayer,onRecord,onOverview}:{
  records:SceneRecord[];filter:SceneFilter;page:number;selectedId:string|null;fitToken:number;
  onLayer:(id:LayerId)=>void;onRecord:(id:string)=>void;onOverview:()=>void;
}){
  const box=useRef<HTMLDivElement>(null),svg=useRef<SVGSVGElement>(null),world=useRef<SVGGElement>(null);
  const behavior=useRef<ZoomBehavior<SVGSVGElement,unknown>|null>(null);
  const [size,setSize]=useState({width:720,height:440});
  const sizeRef=useRef(size);sizeRef.current=size;
  const [scale,setScale]=useState(1);
  const patternId=useId().replace(/:/g,"");
  const scene=useMemo(()=>layoutScene(records,filter,page,size.width,size.height),[records,filter,page,size]);
  useEffect(()=>{
    const el=box.current;if(!el)return;
    const measure=()=>{const r=el.getBoundingClientRect();if(r.width&&r.height)setSize({width:Math.max(280,Math.round(r.width)),height:Math.max(300,Math.round(r.height))});};
    measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const z=zoom<SVGSVGElement,unknown>().scaleExtent([0.65,3.5]).extent((): [[number,number],[number,number]]=>[[0,0],[sizeRef.current.width,sizeRef.current.height]])
      .clickDistance(5).on("zoom.scene",event=>world.current?.setAttribute("transform",event.transform.toString()))
      .on("end.scene",event=>setScale(event.transform.k));
    behavior.current=z;
    select(el).call(z).on("dblclick.zoom",null);
    return()=>{select(el).on(".zoom",null);behavior.current=null;};
  },[]);
  const fit=()=>{if(svg.current&&behavior.current)select(svg.current).call(behavior.current.transform,zoomIdentity);};
  useEffect(()=>{fit();},[fitToken]);
  const zoomBy=(factor:number)=>{if(svg.current&&behavior.current)select(svg.current).call(behavior.current.scaleBy,factor,[size.width/2,size.height/2]);};
  const activate=(node:SceneNode)=>node.kind==="layer"?onLayer(node.layer):onRecord(node.recordId!);
  const {root,nodes}=scene;
  const selectedNode=nodes.find(n=>n.recordId&&n.recordId===selectedId);
  const selectedSource=records.find(r=>r.id===selectedId)?.sourceKey;
  const sharedNodes=selectedNode&&selectedSource?nodes.filter(n=>n.id!==selectedNode.id&&n.recordId&&records.some(r=>r.id===n.recordId&&r.sourceKey===selectedSource)):[];
  return <div className="mp-iv-canvas" ref={box}>
    <div className="mp-iv-canvas-label"><span className="mp-iv-dot"/> {scene.focus?"LAYER DETAIL":"LAYER OVERVIEW"}<small>Saved records • local rendering</small></div>
    <div className="mp-iv-zoom" role="group" aria-label="Scene camera controls">
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={()=>zoomBy(1.25)}><Plus size={17}/></button>
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={()=>zoomBy(.8)}><Minus size={17}/></button>
      <button type="button" aria-label="Fit scene" title="Fit scene" onClick={fit}><Maximize2 size={15}/></button>
      <span>{Math.round(scale*100)}%</span>
    </div>
    <svg ref={svg} className="mp-iv-svg" width="100%" height="100%" viewBox={"0 0 "+size.width+" "+size.height} role="group" aria-label="Interactive professional intelligence graph. Select a layer or record. Drag to pan and zoom with the controls.">
      <defs><pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="#71604f" opacity=".28"/></pattern></defs>
      <rect width={size.width} height={size.height} fill={"url(#"+patternId+")"}/>
      <g ref={world}>
        {[1.4,2.1,2.9].map(mult=><circle key={mult} cx={root.x} cy={root.y} r={root.r*mult} fill="none" stroke="#6ca3d1" strokeOpacity=".25" strokeDasharray="3 8"/>)}
        {nodes.map(n=><line key={"edge:"+n.id} x1={root.x} y1={root.y} x2={n.x} y2={n.y} stroke={n.color} strokeWidth={selectedId===n.recordId?2:1} strokeOpacity={n.kind==="record"&&selectedId===n.recordId?0.85:0.32} strokeDasharray={n.layer==="review"?"4 4":undefined}/>)}
        {selectedNode&&sharedNodes.map(n=><line key={"shared:"+n.id} x1={selectedNode.x} y1={selectedNode.y} x2={n.x} y2={n.y} stroke="#ffb579" strokeWidth="2" strokeOpacity=".85" strokeDasharray="5 6"/>)}
        <g role={scene.focus?"button":undefined} tabIndex={scene.focus?0:undefined} aria-label={scene.focus?"Return to layer overview":"Profile record overview"} onClick={scene.focus?onOverview:undefined} onKeyDown={e=>{if(scene.focus&&(e.key==="Enter"||e.key===" ")){e.preventDefault();onOverview();}}} className={scene.focus?"mp-iv-node":undefined}>
          <circle cx={root.x} cy={root.y} r={root.r+5} fill="none" stroke="#e59158" strokeOpacity=".6" strokeWidth="1"/>
          <circle cx={root.x} cy={root.y} r={root.r} fill="#132337" stroke="#e59158" strokeWidth="1.5"/>
          <text x={root.x} y={root.y-9} textAnchor="middle" fill="#f3ae76" fontSize={size.width<500?9:11} letterSpacing="1.8">{scene.focus?"LAYER":"PROFILE"}</text>
          <text x={root.x} y={root.y+12} textAnchor="middle" fill="#fff1df" fontSize={size.width<500?18:25} fontWeight="600">{scene.focus?scene.focusedCount:records.length}</text>
          <text x={root.x} y={root.y+27} textAnchor="middle" fill="#a99a89" fontSize="9">{scene.focus?"BACK TO MAP":"RECORDS"}</text>
        </g>
        {nodes.map(n=>{
          const active=n.kind==="record"&&selectedId===n.recordId;
          const chars=Math.max(8,Math.floor((n.width-20)/(size.width<500?6:7)));
          const lines=wrappedLabel(n.title,chars);
          return <g key={n.id} className="mp-iv-node" role="button" tabIndex={0} aria-label={n.title+", "+n.subtitle} aria-pressed={n.kind==="record"?active:undefined} onClick={()=>activate(n)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate(n);}}}>
            <title>{n.title} — {n.subtitle}</title>
            <rect x={n.x-n.width/2} y={n.y-n.height/2} width={n.width} height={n.height} rx="7" fill={active?"#362316":"#111e30"} stroke={active?"#ffbd83":n.color} strokeOpacity={active?1:.6} strokeWidth={active?2:1}/>
            <rect x={n.x-n.width/2+1} y={n.y-n.height/2+7} width="3" height={n.height-14} rx="1.5" fill={n.color}/>
            <text x={n.x} y={n.y-(lines.length>1?11:5)} fontSize={size.width<500?10:12} textAnchor="middle" fontWeight="600" fill="#f5eee5">{lines.map((line,i)=><tspan key={i} x={n.x} dy={i===0?0:13}>{line}</tspan>)}</text>
            <text x={n.x} y={n.y+n.height/2-9} textAnchor="middle" fill={n.color} fontSize={size.width<500?9:10}>{n.subtitle}</text>
          </g>;
        })}
      </g>
    </svg>
    <div className="mp-iv-canvas-legend"><span><i/> Layer membership / saved record</span><span><i className="mp-iv-dashed"/> {sharedNodes.length?"Shared saved source":"Review item"}</span><span>Connections do not imply personal relationships.</span></div>
  </div>;
}

function Workbench({mp,linkedReports,onAction,onClose,onTrail,notes,onSelfConversation,onRemoveReflection,initialMode="spatial"}:Props&{onClose:()=>void}){
  const scene=useMemo(()=>buildIntelligenceScene(mp,linkedReports),[mp,linkedReports]);
  const [filter,setFilter]=useState<SceneFilter>(defaultSceneFilter);
  const [viewMode,setViewMode]=useState<ViewMode>(initialMode);
  const [brainPose,setBrainPose]=useState(INITIAL_BRAIN_POSE);
  const spatialMemory=useRef<SpatialMemory|null>(null);
  const [focusWorkspace,setFocusWorkspace]=useState(false);
  const [panelRequest,setPanelRequest]=useState<{panel:"layers"|"details";serial:number}|null>(null);
  const researchFlow=useMemo(()=>savedResearchFlow(mp),[mp]);
  const sourceCounts=useMemo(()=>new Map(researchFlow.sources.flatMap(s=>s.sourceKey?[[s.sourceKey,sourceRecordCount(scene,s.sourceKey)] as const]:[])),[scene,researchFlow]);
  const [trailStart,setTrailStart]=useState<string|null>(null);
  const [trailEnd,setTrailEnd]=useState<string|null>(null);
  const [selectedId,setSelectedId]=useState<string|null>(null),[page,setPage]=useState(0),[fitToken,setFitToken]=useState(0);
  const inspectorRef=useRef<HTMLElement>(null),centerRef=useRef<HTMLElement>(null),layersRef=useRef<HTMLElement>(null);
  const layerAnchor=useRef<{element:HTMLElement;top:number;scroller:HTMLElement}|null>(null);
  const preserveLayerAnchor=(element:HTMLElement)=>{
    if(!window.matchMedia("(max-width:900px),(max-height:640px)").matches)return;
    const scroller=element.closest<HTMLElement>(".mp-iv-dialog");
    if(scroller)layerAnchor.current={element,top:element.getBoundingClientRect().top,scroller};
  };
  useLayoutEffect(()=>{
    const anchor=layerAnchor.current;layerAnchor.current=null;
    if(anchor&&anchor.element.isConnected)anchor.scroller.scrollTop+=anchor.element.getBoundingClientRect().top-anchor.top;
  },[filter]);
  const revealPanel=(panel:"layers"|"details")=>{setFocusWorkspace(false);setPanelRequest(p=>({panel,serial:(p?.serial??0)+1}));};
  useEffect(()=>{if(!panelRequest||focusWorkspace)return;const el=panelRequest.panel==="details"?inspectorRef.current:layersRef.current;el?.scrollTo({top:0});el?.scrollIntoView({block:"nearest",behavior:"instant"});},[panelRequest,focusWorkspace]);
  const [command,setCommand]=useState(""),[status,setStatus]=useState("Select a layer to explore its records."),[playing,setPlaying]=useState(false);
  // Layer focus only changes the inspector; it is not a visibility filter.
  const visibilityLayers=filter.layers,visibilityThrough=filter.through,visibilityUndated=filter.includeUndated,visibilityQuery=filter.query;
  const visible=useMemo(()=>filterScene(scene,{layers:visibilityLayers,through:visibilityThrough,includeUndated:visibilityUndated,query:visibilityQuery,focus:null}),[scene,visibilityLayers,visibilityThrough,visibilityUndated,visibilityQuery]);
  const focused=useMemo(()=>filter.focus?layerRecords(visible,filter.focus):[],[filter.focus,visible]);
  const pageCount=Math.max(1,Math.ceil(focused.length/SCENE_PAGE_SIZE)),safePage=Math.min(page,pageCount-1);
  const currentRecords=focused.slice(safePage*SCENE_PAGE_SIZE,(safePage+1)*SCENE_PAGE_SIZE);
  const selected=filter.focus?focused.find(r=>r.id===selectedId):undefined;
  const priorBrain=useRef<IntelligenceBrainSnapshot|null>(null);
  const brainSnapshot=useMemo(()=>viewMode==="brain"||viewMode==="research"?retainIntelligenceBrain(visible,selected?.id??null,priorBrain.current):null,[visible,selected?.id,viewMode]);
  useLayoutEffect(()=>{priorBrain.current=brainSnapshot},[brainSnapshot]);
  const brain=brainSnapshot?.graph??null;
  const related=selected?relatedSceneRecords(scene,selected):[];
  const capture=useMemo(()=>captureDocument(mp,selected?.sourceKey),[mp,selected?.sourceKey]);
  const patternRecords=useMemo(()=>{const allowed=new Set(mp.sources.filter(s=>!!captureDocument(mp,"saved:"+s.id)).map(s=>"saved:"+s.id));return scene.records.filter(r=>!!r.sourceKey&&allowed.has(r.sourceKey));},[mp,scene]);
  const selectedMarkers=selected?.id.startsWith("passage:")&&capture?languageMarkers(selected.detail):[];
  const trace=useMemo(()=>trailStart?traceSourcePath(scene.records,trailStart,trailEnd??undefined):null,[scene,trailStart,trailEnd]);
  const trailIds=trace?.kind==="traceable"?trace.ids:[];
  const visibleIds=useMemo(()=>new Set(visible.map(r=>r.id)),[visible]);
  const traceHidden=trailIds.some(id=>!visibleIds.has(id));
  const trailOrigin=trailStart?scene.records.find(r=>r.id===trailStart):undefined;
  const counts=useMemo(()=>new Map(LAYERS.map(l=>[l.id,scene.records.filter(r=>r.layer===l.id).length])),[scene]);
  const years=useMemo(()=>yearBands(filterScene(scene,{...filter,through:null,includeUndated:false})),[scene,filter]);
  const available=useMemo(()=>new Map(LAYERS.map(l=>[l.id,visible.filter(r=>r.layer===l.id).length])),[visible]);
  // Inferred layer membership (omni-infer): every saved record and quote into each layer its wording fits.
  // Shown only where the confirmed count is zero, labelled with probability and the verbatim quote; never saved as a record.
  const inferredLayers=useMemo(()=>{
    const recLayer=new Map<string,LayerId>(), seen=new Set<string>(), units:InferUnit[]=[];
    for(const r of scene.records){if(r.layer==="sources"||r.layer==="review"||!r.detail)continue;recLayer.set(r.id,r.layer);seen.add(r.detail.trim());units.push({id:r.id,text:r.detail,host:r.sourceName,url:r.url,name:r.title});}
    for(const q of quoteBank(mp))if(!seen.has(q.text.trim()))units.push(unitFromBank(q));
    return inferLayers(units,(u,layer)=>recLayer.get(u.id)===layer);
  },[scene,mp]);
  const draft=useMemo(()=>sceneQuestion(selected?visible:filter.focus?focused:visible,selected),[visible,selected,filter.focus,focused]);
  const [pinned,setPinned]=useState<string[]>([]);
  const pins=pinned.flatMap(id=>scene.records.find(r=>r.id===id)??[]);
  const peak=Math.max(1,...Array.from(years.values(),v=>v.total));
  const fit=()=>{setBrainPose(INITIAL_BRAIN_POSE);setFitToken(n=>n+1);};
  const clearSelection=()=>{setPage(0);setSelectedId(null);};
  const overview=()=>{setPlaying(false);setFilter(f=>({...f,focus:null}));clearSelection();setStatus("Layer overview. Select any layer to inspect.");};
  const reset=()=>{setTrailStart(null);setTrailEnd(null);setPlaying(false);setFilter(defaultSceneFilter());clearSelection();fit();setStatus("All layers and dates restored.");};
  const showLayer=(layer:LayerId)=>{
    setPlaying(false);
    setFilter(f=>({...f,focus:layer,layers:f.layers.includes(layer)?f.layers:[...f.layers,layer]}));clearSelection();
    setStatus("Showing "+LAYERS.find(l=>l.id===layer)!.label.toLowerCase()+". Select a record to inspect its source.");
  };
  const openRecord=(record:SceneRecord)=>{
    let next:SceneFilter={...filter,focus:record.layer,layers:filter.layers.includes(record.layer)?filter.layers:[...filter.layers,record.layer]};
    if(!filterScene(scene,next).some(r=>r.id===record.id)){
      next={...next,query:"",includeUndated:record.year===null?true:next.includeUndated,through:record.year!==null&&next.through!==null&&record.year>next.through?record.year:next.through};
      setStatus("Filters adjusted to reveal the selected source record.");
    }else setStatus("Selected: "+record.title);
    const index=layerRecords(filterScene(scene,next),record.layer).findIndex(r=>r.id===record.id);
    setPlaying(false);setFilter(next);setPage(Math.max(0,Math.floor(index/SCENE_PAGE_SIZE)));setSelectedId(record.id);inspectorRef.current?.scrollTo({top:0});
  };
  const inspectCapture=(source:FlowSource)=>{
    const record=sourceForFlow(scene,source);
    if(!record){setStatus("This capture is not eligible for the professional record graph. No finding was created.");return;}
    openRecord(record);
  };
  const inspectRecordById=(id:string)=>{const record=scene.records.find(r=>r.id===id);if(record)openRecord(record);};
  const startTrace=()=>{
    if(!selected)return;
    const next=traceSourcePath(scene.records,selected.id);
    if(next.kind==="unavailable"){setStatus(next.description);return;}
    setTrailStart(selected.id);setTrailEnd(null);setViewMode("spatial");
    setFilter(f=>({...f,layers:[...new Set([...f.layers,"sources" as LayerId])],query:"",through:null,includeUndated:true}));
    setPlaying(false);setStatus("Tracing the exact saved source. Select another record to compare its source path.");
  };
  const compareTrace=()=>{
    if(!selected||!trailStart||selected.id===trailStart)return;
    setTrailEnd(selected.id);setStatus(traceSourcePath(scene.records,trailStart,selected.id).description);
  };
  const clearTrace=()=>{setTrailStart(null);setTrailEnd(null);setStatus("Source trace cleared.");};
  const revealTrace=()=>{
    const layers=scene.records.filter(r=>trailIds.includes(r.id)).map(r=>r.layer);
    setFilter(f=>({...f,layers:[...new Set([...f.layers,...layers])],query:"",through:null,includeUndated:true}));setPlaying(false);setViewMode("spatial");setStatus("Filters expanded to reveal the saved source path.");
  };
  const toggleLayer=(layer:LayerId)=>{
    setPlaying(false);
    setFilter(f=>{const layers=f.layers.includes(layer)?f.layers.filter(l=>l!==layer):[...f.layers,layer];return {...f,layers,focus:f.focus&&layers.includes(f.focus)?f.focus:null};});
    clearSelection();setStatus("Layer filters updated.");
  };
  const setQuery=(query:string)=>{setPlaying(false);setFilter(f=>({...f,query}));clearSelection();};
  const changeYear=(through:number|null)=>{setPlaying(false);setFilter(f=>({...f,through}));clearSelection();};
  const togglePlayback=()=>{
    if(playing){setPlaying(false);return;}
    if(scene.minYear===null||scene.maxYear===null)return;
    setFilter(f=>({...f,through:f.through===null||f.through>=(scene.maxYear??0)?scene.minYear:f.through}));
    clearSelection();setPlaying(true);setStatus("Playing saved record years, not a reconstruction of real-time events.");
  };
  useEffect(()=>{
    if(!playing||scene.maxYear===null||filter.through===null)return;
    if(filter.through>=scene.maxYear){setPlaying(false);return;}
    const timer=window.setTimeout(()=>{setFilter(f=>({...f,through:Math.min(scene.maxYear!, (f.through??scene.minYear!)+1)}));clearSelection();},750);
    return()=>window.clearTimeout(timer);
  },[playing,filter.through,scene.maxYear,scene.minYear]);
  const goTo=(action:WorkspaceAction,draft?:string)=>{if(onAction(action,draft)){setPlaying(false);onClose();}};

  const applyPreset=(preset:typeof presets[number])=>{
    setPlaying(false);setTrailStart(null);setTrailEnd(null);clearSelection();
    setFilter(f=>({...f,layers:[...preset.layers],focus:null}));
    setStatus(preset.title+" layers selected. Your search and date filters remain active.");
  };
  const runCommand=(raw:string)=>{
    const commandName=raw.trim().toLowerCase();
    if(/^(?:open |show )?(?:patterns|reasoning patterns|self reflection|reflection)$/.test(commandName)){setPlaying(false);setViewMode("patterns");setStatus("Review observed language markers and check the source.");setCommand("");return;}
    if(/^(?:open |show )?(?:research flow|research sequence|research)$/.test(commandName)){setPlaying(false);setViewMode("research");setStatus("Research and evidence share this inspector. Select a saved capture.");setCommand("");return;}
    if(/^(?:open |show )?(?:brain|evidence brain|brain view)$/.test(commandName)){setPlaying(false);setViewMode("brain");setStatus("Evidence Brain: select any visible record.");setCommand("");return;}
    const parsed=parseSceneCommand(raw);
    switch(parsed.kind){
      case "spatial":setViewMode("spatial");setStatus("Spatial evidence view. Drag to rotate. Scroll or pinch to zoom.");break;
      case "map":setViewMode("map");setStatus("2D layer map restored.");break;
      case "trace":if(selected)startTrace();else setStatus("Select a source-linked record first.");break;
      case "clear-trace":clearTrace();break;
      case "layer":showLayer(parsed.layer);break;
      case "overview":reset();break;
      case "fit":fit();setStatus("Camera fitted to scene.");break;
      case "year":changeYear(parsed.year);setStatus("Showing records through "+parsed.year+".");break;
      case "query":{
        const next={...filter,query:parsed.query,focus:null};
        const matches=filterScene(scene,next);
        const layers=[...new Set(matches.map(r=>r.layer))];
        setFilter({...next,focus:layers.length===1?layers[0]:null});clearSelection();
        if(matches.length===1) {
          setFilter({...next,focus:matches[0].layer});setPage(0);setSelectedId(matches[0].id);
        }
        setStatus(matches.length+" saved record(s) match the search.");break;
      }
      case "timeline":if(!playing)togglePlayback();break;
      case "meeting":goTo("prep");break;
      case "conversation":goTo("chat","What documented professional work should we discuss?");break;
      case "selected-source":{
        const src=selected?.sourceKey?scene.records.find(r=>r.layer==="sources"&&r.sourceKey===selected.sourceKey):undefined;
        if(src)openRecord(src);else setStatus("Select a source-linked record first. Review its source in the inspector.");break;
      }
      default:setStatus("Try: show career, show decisions, show gaps, find delivery, through 2020, or prepare for a meeting.");
    }
    setCommand("");
  };
  const saveView=()=>{
    try{const {layers,focus,through,includeUndated}=filter;sessionStorage.setItem(storageKey(mp.id),JSON.stringify({layers,focus,through,includeUndated,viewMode}));setStatus("View saved for this profile in this browser tab. Search text is not saved.");}
    catch{setStatus("Browser session storage is unavailable.");}
  };
  const restoreView=()=>{
    try{const raw=JSON.parse(sessionStorage.getItem(storageKey(mp.id))??"null");const saved=validateSavedView(raw);if(!saved){setStatus("No saved view for this profile in this tab.");return;}setPlaying(false);if(["map","spatial","research","brain","patterns","memory","cog"].includes(raw.viewMode))setViewMode(raw.viewMode);setFilter({...saved,query:""});clearSelection();fit();setStatus("Saved view restored.");}
    catch{setStatus("Saved view could not be restored.");}
  };
  const layer=filter.focus?LAYERS.find(l=>l.id===filter.focus):undefined;
  return <>
    <header className="mp-iv-header">
      <div className="mp-iv-brand"><Radar size={25}/><div><div className="mp-iv-kicker">MINDPRINT / RESEARCH INTELLIGENCE</div><Dialog.Title className="mp-iv-title">Intelligence View</Dialog.Title></div></div>
      {!mp.demo && <WorkspaceNetworkLauncher personId={mp.id} onNavigate={onClose}/>}
      <div className="mp-iv-subject"><strong>{scene.name}</strong><PersonalityColor mp={mp} compact/><span>{scene.demo?"Synthetic demo • not real evidence":"Private workspace • saved professional records"}</span></div>
      <Dialog.Close asChild><button type="button" className="mp-iv-close" aria-label="Close Intelligence View" title="Close Intelligence View"><X size={21}/></button></Dialog.Close>
    </header>
    <Dialog.Description className="mp-iv-sr">Explore documented professional records by layer, inspect sources, and filter by recorded year. All controls are local unless you explicitly open an existing tool.</Dialog.Description>
    <div className="mp-iv-command-bar">
      <form onSubmit={e=>{e.preventDefault();runCommand(command);}}><Search size={17}/><input aria-label="Intelligence view command" value={command} maxLength={240} onChange={e=>setCommand(e.target.value)} placeholder="Show career, find delivery, through 2020…"/><button type="submit" className="mp-iv-accent" disabled={!command.trim()}>Run</button></form>
      <div className="mp-iv-command-actions">
        <button type="button" className="mp-iv-ai" disabled={!draft} title="Preview a question with up to four saved excerpts in the profile assistant" onClick={()=>goTo("chat",draft)}><Radar size={15}/>{selected?"Ask about record":"Ask about view"}</button><button type="button" onClick={()=>goTo("prep")}><CalendarDays size={15}/> Meeting brief</button><button type="button" onClick={()=>goTo("chat","What documented professional work should we discuss?")}>Conversation <ArrowRight size={14}/></button></div>
    </div>
    <div className="mp-iv-workbench" data-focus-mode={focusWorkspace}>
      <aside className="mp-iv-layers" aria-label="Information layers" ref={layersRef}>
        <div className="mp-iv-section-heading"><Layers3 size={17}/><span>Information layers</span></div>
        <p className="mp-iv-muted">Check to show. Select a name to explore.</p>
        <div className="mp-layer-presets">{presets.map(p=><button key={p.title} type="button" aria-pressed={filter.layers.length===p.layers.length&&p.layers.every(id=>filter.layers.includes(id))} onClick={()=>applyPreset(p)}>{p.title}</button>)}</div>
        <div className="mp-iv-layer-list">{LAYERS.map(l=><div key={l.id} style={{"--layer":l.color,"--portion":(100*(available.get(l.id)??0)/Math.max(1,...counts.values()))+"%"} as React.CSSProperties} className={"mp-iv-layer"+(filter.focus===l.id?" is-focused":"")}>
          <input type="checkbox" aria-label={"Show "+l.label+" layer"} checked={filter.layers.includes(l.id)} onChange={()=>toggleLayer(l.id)}/>
          <button type="button" aria-pressed={filter.focus===l.id} onClick={e=>{preserveLayerAnchor(e.currentTarget);showLayer(l.id)}} title={l.description}><span className="mp-iv-layer-color" style={{background:l.color}}/><span>{l.label}</span>{(()=>{const on=filter.layers.includes(l.id),n=available.get(l.id)??0,x=on&&n===0&&(counts.get(l.id)??0)===0?inferredLayers[l.id as InferLayer]:undefined;
            return x?<b className="mp-iv-inferred" aria-label={l.label+": "+x.value+" inferred, "+x.p+" percent"} title={inferLabel(x.p)+" · not confirmed records · "+x.basis+(x.cites[0]?" · “"+x.cites[0].text.slice(0,160)+"” ("+x.cites[0].host+")":"")}>~{x.value}<small>{x.p}%</small></b>
              :<b title={(counts.get(l.id)??0)+" saved"}>{on?n:"Off"}</b>;})()}</button>
        </div>)}</div>
        <div className="mp-iv-research-summary" aria-label="Saved research overview"><span className="mp-iv-kicker">RESEARCH / SAVED CAPTURES</span>{researchFlow.metrics.map(m=><div key={m.label}><span>{m.label}</span><strong>{m.value}</strong></div>)}<button type="button" onClick={()=>{setPlaying(false);setViewMode("research")}}>Explore research flow <ArrowRight size={14}/></button></div>
        <div className="mp-iv-side-actions"><button type="button" onClick={reset}><RotateCcw size={14}/> Reset view</button><button type="button" onClick={saveView}><Save size={14}/> Save view</button><button type="button" onClick={restoreView}>Restore saved view</button></div>
        <p className="mp-iv-note">Counts follow your filters. ~N in dashed amber = inferred from wording, not confirmed; hover for the quote. Views save in this tab. Pins clear on close.</p>
      </aside>
      <main className="mp-iv-center" ref={centerRef}>
        <div className="mp-iv-scene-toolbar"><div>{layer?<button type="button" onClick={overview}><ArrowLeft size={15}/> Overview</button>:<span className="mp-iv-kicker">PROFESSIONAL RECORD MAP</span>}<strong>{layer?.label??"All enabled layers"}</strong></div>
          <label className="mp-iv-filter"><Search size={14}/><input aria-label="Filter saved records" value={filter.query} onChange={e=>setQuery(e.target.value)} placeholder="Filter records"/>{filter.query&&<button type="button" aria-label="Clear record filter" onClick={()=>setQuery("")}><X size={14}/></button>}</label>
        </div>
        <div className="mp-iv-mode-bar mp-iv-unified-modes" role="group" aria-label="Intelligence visualization mode">{([["research","Research flow"],["spatial","3D spatial"],["brain","Evidence brain"],["patterns","Patterns"],["memory","Living memory"],["cog","COG Maintenance"],["map","2D map"]] as const).map(([mode,label])=><button key={mode} type="button" aria-pressed={viewMode===mode} onClick={()=>{setPlaying(false);setViewMode(mode);}}>{label}</button>)}{onTrail&&<button type="button" onClick={()=>{setPlaying(false);onClose();onTrail();}}>4D Life Trail</button>}<button type="button" aria-pressed={focusWorkspace} onClick={()=>setFocusWorkspace(v=>!v)}>{focusWorkspace?"Show panels":"Focus workspace"}</button><button type="button" onClick={()=>revealPanel("layers")}>Filters</button><button type="button" onClick={()=>revealPanel("details")}>Details</button></div>
        <div className="mp-iv-selection-strip" aria-live="polite"><span>{selected?"Selected record":"Explore"}</span><strong>{selected?.title??"Choose a record, source or layer"}</strong>{selected&&<button type="button" onClick={()=>revealPanel("details")}>Inspect evidence <ChevronRight size={14}/></button>}</div>
        {viewMode==="cog"?<CogMaintenancePanel key={mp.id} mp={mp}/>:viewMode==="memory"?<MemoryRecallPanel key={mp.id} mp={mp} onAsk={query=>goTo("chat",query)}/>:viewMode==="research"?<ResearchFlowPanel embedded flow={researchFlow} selectedSourceKey={selected?.sourceKey} sourceCounts={sourceCounts} onInspectSource={inspectCapture} onShowGraph={()=>setViewMode("spatial")} graph={brain??undefined} selectedRecordId={selected?.id} onInspectRecord={inspectRecordById} brainPose={brainPose} setBrainPose={setBrainPose} onShowPatterns={()=>setViewMode("patterns")}/>:viewMode==="patterns"?<PatternReflectionPanel profileId={mp.id} initialScope={initialMode==="patterns"?"self":"records"} records={patternRecords} notes={notes} onOpenRecord={id=>{inspectRecordById(id);setViewMode("research")}} onDiscuss={prompt=>goTo("chat",prompt)} onSelfConversation={onSelfConversation?prompt=>{setPlaying(false);onClose();onSelfConversation(prompt)}:undefined} onRemoveReflection={onRemoveReflection}/>:viewMode==="brain"&&brain?<div className="mp-iv-evidence-brain"><EvidenceBrain nodes={brain.nodes} edges={brain.edges} selectedId={selected?.id} onSelect={inspectRecordById} reset={fitToken} viewPose={brainPose} onPose={setBrainPose}/>{brain.availableCount>brain.nodes.length&&<p className="mp-iv-note">Showing {brain.nodes.length} of {brain.availableCount} records. Use layer or text filters to inspect more.</p>}</div>:viewMode==="spatial"?<SpatialIntelligenceCanvas navigationMemory={spatialMemory} allRecords={scene.records} records={visible} filter={filter} page={safePage} selectedId={selected?.id??null} fitToken={fitToken} trailIds={trailIds} onLayer={showLayer} onRecord={id=>{const r=visible.find(r=>r.id===id);if(r)openRecord(r);}}/>:<SceneCanvas records={visible} filter={filter} page={safePage} selectedId={selected?.id??null} fitToken={fitToken} onLayer={showLayer} onRecord={id=>{const r=visible.find(r=>r.id===id);if(r)openRecord(r);}} onOverview={overview}/>}
        {viewMode!=="memory"&&viewMode!=="cog"&&<><div className="mp-iv-scene-footer"><span>{filter.focus?focused.length:visible.length} matching record(s){filter.focus? " in layer":""}</span>{filter.focus&&<div className="mp-iv-pagination"><button type="button" aria-label="Previous record page" disabled={safePage===0} onClick={()=>{setPage(safePage-1);setSelectedId(null);}}><ChevronLeft size={15}/></button><span>{safePage+1} / {pageCount}</span><button type="button" aria-label="Next record page" disabled={safePage>=pageCount-1} onClick={()=>{setPage(safePage+1);setSelectedId(null);}}><ChevronRight size={15}/></button></div>}<span>{filter.through===null?"All years":"Through "+filter.through}</span></div>
        <section className="mp-iv-timeline" aria-label="Professional record timeline">
          <div className="mp-iv-timeline-heading"><div><CalendarDays size={16}/><strong>Record timeline</strong></div><div><button type="button" onClick={togglePlayback} disabled={scene.minYear===null||scene.minYear===scene.maxYear} aria-label={playing?"Pause timeline":"Play timeline"}>{playing?<Pause size={14}/>:<Play size={14}/>} {playing?"Pause":"Play"}</button><button type="button" onClick={()=>changeYear(null)}>All years</button></div></div>
          {scene.minYear!==null&&scene.maxYear!==null?<>
            <div className="mp-iv-histogram" aria-hidden="true">{Array.from({length:scene.maxYear-scene.minYear+1},(_,i)=>scene.minYear!+i).map(y=><span key={y} title={y+" · "+(years.get(y)?.description??"No records")} style={{background:years.get(y)?.background??"transparent",height:Math.max(2,((years.get(y)?.total??0)/peak)*100)+"%",opacity:filter.through!==null&&y>filter.through?0.25:0.9}}/>)}</div>
            <input className="mp-iv-range" aria-label="Show records through year" type="range" min={scene.minYear} max={scene.maxYear} step={1} value={Math.min(scene.maxYear,Math.max(scene.minYear,filter.through??scene.maxYear))} onChange={e=>changeYear(Number(e.target.value))}/>
            <div className="mp-iv-timeline-labels"><span>{scene.minYear}</span><b>{filter.through===null?"All recorded years":"Through "+filter.through}</b><span>{scene.maxYear}</span></div>
          </>:<p className="mp-iv-muted">Explore the records by topic or source.</p>}
          <label className="mp-iv-undated"><input type="checkbox" checked={filter.includeUndated} onChange={e=>{setFilter(f=>({...f,includeUndated:e.target.checked}));clearSelection();}}/> Include source context outside the timeline</label>
          <p className="mp-iv-note">Dates are saved source dates, report upload dates or documented period start years. They do not establish when an event occurred or a role was active.</p>
        </section></>}
      </main>
      <aside className="mp-iv-inspector" aria-label="Evidence inspector" ref={inspectorRef}>
        <div className="mp-iv-section-heading"><Crosshair size={17}/><span>Record inspector</span></div>
        <button type="button" className="mp-back-map" onClick={()=>centerRef.current?.scrollIntoView({block:"start"})}>Back to graph</button>
        {pins.length>0&&<section className="mp-pinboard"><div className="mp-iv-kicker">Compare records · {pins.length}/3</div>
          {pins.map(r=><article key={r.id}><button type="button" onClick={()=>openRecord(r)}>{r.title}</button><p>{r.detail.slice(0,170)}{r.detail.length>170?"…":""}</p><small>{r.sourceName}{r.year&&" · "+r.year}</small><button type="button" aria-label={"Unpin "+r.title} onClick={()=>setPinned(ids=>ids.filter(id=>id!==r.id))}><X size={13}/></button></article>)}
          {pins.length>1&&<button className="mp-iv-ai" type="button" onClick={()=>goTo("chat",sceneQuestion(pins)+" Compare the pinned records side by side. Distinguish different contexts from genuine contradictions. Flag records sharing the same source.")}>Compare with AI ↗</button>}
        </section>}
        {trailOrigin&&<section className="mp-iv-trail" aria-label="Source investigation path"><div className="mp-iv-kicker">SOURCE INVESTIGATION PATH</div><strong>{trailOrigin.title}</strong><p>{trace?.description}</p>{trace?.kind==="traceable"&&<ol>{trailIds.map((id,i)=>{const r=scene.records.find(r=>r.id===id);return r?<li key={id}><button type="button" onClick={()=>openRecord(r)}><span>{i+1}</span>{r.title}</button></li>:null;})}</ol>}{traceHidden&&<button type="button" onClick={revealTrace}>Reveal hidden path records</button>}<button type="button" onClick={clearTrace}>Clear source trace</button></section>}
        {selected?<div className="mp-iv-selected">
          <button type="button" onClick={()=>{setSelectedId(null);}} className="mp-iv-back"><ArrowLeft size={14}/> Layer records</button>
          <div className="mp-iv-kicker">{provenanceLabel[selected.provenance]}</div><h3>{selected.title}</h3>
          {sceneQuestion([selected])&&!pinned.includes(selected.id)&&<button type="button" disabled={pinned.length>=3} onClick={()=>setPinned(ids=>[...ids,selected.id])}>Pin for comparison</button>}
          <p className="mp-iv-record-detail">{selected.detail}</p>
          {selected.dateLabel&&<p className="mp-iv-date">{selected.dateLabel}</p>}
          <div className="mp-iv-origin"><span className="mp-iv-kicker">ORIGIN</span><strong>{selected.sourceName}</strong>{selected.url&&<a href={selected.url} target="_blank" rel="noopener noreferrer">Open original source <ExternalLink size={13}/></a>}{selected.sourceKey&&<button type="button" onClick={()=>{setPlaying(false);setViewMode("research");}}>Highlight capture in Research Flow</button>}</div>
          {!!selectedMarkers.length&&<section className="mp-iv-capture"><h4>Observed language markers</h4>{selectedMarkers.map(m=><p key={m.id} style={{color:PATTERNS.find(p=>p.id===m.id)?.color}}>{PATTERNS.find(p=>p.id===m.id)?.label} · “{m.marker}”</p>)}<p className="mp-iv-note">These labels describe the words, not measured brain activity or a personal trait.</p><button type="button" onClick={()=>setViewMode("patterns")}>Compare language patterns</button></section>}
          {capture&&<details className="mp-iv-capture" key={capture.id}><summary>Full saved professional source</summary>{capture.date&&/\b(?:19|20)\d{2}\b/.test(capture.date)&&<p className="mp-iv-note">Source captured {capture.date}. This refers to the document.</p>}<pre>{capture.text}</pre></details>}
          {selected.comparison?.map((r,i)=><div key={i} className="mp-iv-comparison"><strong>{r.value}</strong><p>{r.record}</p>{r.url?<a href={r.url} target="_blank" rel="noopener noreferrer">{r.sourceName} <ExternalLink size={12}/></a>:<small>{r.sourceName}</small>}</div>)}
          {selected.sourceKey&&<div className="mp-iv-trace-actions"><button type="button" onClick={startTrace}>Trace exact source</button>{trailStart&&trailStart!==selected.id&&<button type="button" onClick={compareTrace}>Compare with trace origin</button>}</div>}
          {related.length>0&&<section><h4>Same saved document · {related.length}</h4><p className="mp-iv-note">Document links are not independent corroboration.</p><div className="mp-iv-record-list">{related.slice(0,12).map(r=><button type="button" key={r.id} onClick={()=>openRecord(r)}><span>{r.title}</span><small>{LAYERS.find(l=>l.id===r.layer)?.label}</small><ChevronRight size={14}/></button>)}</div>{related.length>12&&<p className="mp-iv-note">Showing 12 related records. Open their layers for the full list.</p>}</section>}
          <button className="mp-iv-accent mp-iv-wide" type="button" onClick={()=>goTo(selected.layer==="business"?"golden-reports":"evidence")}>{selected.layer==="business"?"Open linked Golden Reports":"Open profile evidence"}<ArrowRight size={14}/></button>
        </div>:layer?<div className="mp-iv-layer-detail"><div className="mp-iv-kicker">LAYER DETAIL</div><h3>{layer.label}</h3><p className="mp-iv-muted">{layer.description}</p><p className="mp-iv-count">{focused.length}<small> matching records</small></p>{currentRecords.length?<div className="mp-iv-record-list">{currentRecords.map(r=><button key={r.id} type="button" onClick={()=>openRecord(r)}><span>{r.title}</span><small>{r.dateLabel||r.sourceName||provenanceLabel[r.provenance]}</small><ChevronRight size={14}/></button>)}</div>:<p className="mp-iv-muted">No saved records match these filters. Change the year, search, or layer.</p>}</div>:<div className="mp-iv-layer-detail"><div className="mp-iv-kicker">PROFILE OVERVIEW</div><h3>{scene.name}</h3><p className="mp-iv-muted">Select a point for the source excerpt. Pin up to three records to compare them.</p><div className="mp-iv-stat"><strong>{visible.length}</strong><span>Matching records</span></div><div className="mp-iv-stat"><strong>{visible.filter(r=>r.layer==="sources").length}</strong><span>Visible source nodes</span></div><div className="mp-iv-stat"><strong>{visible.filter(r=>r.layer==="review").length}</strong><span>Review prompts</span></div><div className="mp-iv-examples"><h4>Explore records</h4>{visible.filter(r=>r.layer!=="sources"&&r.layer!=="review").slice(0,3).map(r=><button type="button" key={r.id} onClick={()=>openRecord(r)}><span>{r.title.slice(0,65)}<small className="mp-related-date">{r.dateLabel??r.sourceName}</small></span><ChevronRight size={13}/></button>)}<h4>Try a command</h4>{["Show career","Show decisions","Show sources","Show gaps"].map(c=><button type="button" key={c} onClick={()=>runCommand(c)}>{c}<ChevronRight size={14}/></button>)}</div></div>}
      </aside>
    </div>
    <footer className="mp-iv-status" role="status"><span className="mp-iv-dot"/><span>{status}</span><span className="mp-iv-local">LOCAL VIEW · NO NEW PROVIDER CALL</span></footer>
  </>;
}
export function IntelligenceView(props:Props){
  const [open,setOpen]=useState(!!props.openRequest);
  const [entryMode,setEntryMode]=useState<ViewMode>(props.initialMode??(props.profileEntry?"research":"spatial"));
  const entryFlow=useMemo(()=>savedResearchFlow(props.mp),[props.mp]);
  const seenRequest=useRef(props.openRequest??0);
  const seenPatternRequest=useRef(0);
  useEffect(()=>{const request=props.patternRequest??0;if(request>seenPatternRequest.current){setEntryMode("patterns");setOpen(true);}seenPatternRequest.current=request;},[props.patternRequest]);
  useEffect(()=>{const request=props.openRequest??0;if(request>seenRequest.current){setEntryMode(props.initialMode??(props.profileEntry?"research":"spatial"));setOpen(true);}seenRequest.current=request},[props.openRequest]);
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    {props.profileEntry?<section className="mp-iv-launch" aria-label="Research and Intelligence workspace"><div><span className="mp-iv-kicker">CONNECTED RESEARCH / INTELLIGENCE</span><h2>Research &amp; Intelligence View</h2><p>Follow the saved research into evidence, source paths and spatial records in one workspace.</p><div className="mp-iv-launch-stats">{entryFlow.metrics.map(m=><span key={m.label}><strong>{m.value}</strong> {m.label}</span>)}</div></div><div className="mp-iv-launch-actions"><Dialog.Trigger asChild><button className="mp-iv-trigger" type="button" onClick={()=>setEntryMode("research")}><Radar size={16}/> Open research intelligence <ArrowRight size={15}/></button></Dialog.Trigger><button type="button" onClick={()=>{setEntryMode("spatial");setOpen(true);}}>3D intelligence</button><button type="button" onClick={()=>{setEntryMode("brain");setOpen(true);}}>Evidence brain</button></div></section>:<Dialog.Trigger asChild><button type="button" className="mp-iv-trigger"><Radar className="h-4 w-4 shrink-0"/> Intelligence View</button></Dialog.Trigger>}
    <Dialog.Portal><Dialog.Overlay className="mp-iv-overlay"/><Dialog.Content className="mp-iv-dialog">{open&&<Workbench key={props.mp.id} {...props} initialMode={entryMode} onClose={()=>setOpen(false)}/>}</Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}

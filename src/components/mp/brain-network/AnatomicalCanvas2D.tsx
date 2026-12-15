import {useEffect,useMemo,useRef,useState} from "react";
import {Activity,Eye,EyeOff,Maximize2,Minus,Plus} from "lucide-react";
import {generateAnatomicalBrainNetwork} from "@/lib/mindprint/brain-network/brainGeometry";
import {spreadBrainNodePositions} from "@/lib/mindprint/brain-network/brain-node-spread";
import type {MindprintNode} from "@/lib/mindprint/brain-network/types";
import type {BrainCanvasProps} from "./BrainCanvas";

type Camera={yaw:number;pitch:number;zoom:number;x:number;y:number};
const initialCamera=():Camera=>({yaw:.12,pitch:.04,zoom:1,x:0,y:0});
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
type Point={x:number;y:number;z:number};
type Marker={node:MindprintNode;x:number;y:number;z:number;selected:boolean;connected:boolean};
const geometry=()=>generateAnatomicalBrainNetwork(1);
let cachedGeometry:ReturnType<typeof geometry>|undefined;
function originalGeometry(){return cachedGeometry??=geometry();}

// This is a software projection of the SAME anatomical mesh, not the
// unrelated evidence-map point cloud. No WebGL context or remote requests.
export function AnatomicalCanvas2D({profile,selectedNode,onSelectNode,activeCategory,autoRotate,visualStyle,resetCameraTrigger,heatmapMode,onToggleHeatmap,presentation=false,reducedMotion=false}:BrainCanvasProps){
  const canvas=useRef<HTMLCanvasElement>(null),host=useRef<HTMLDivElement>(null);
  const camera=useRef(initialCamera());
  const dirty=useRef(true);
  const markers=useRef<Marker[]>([]);
  const [labels,setLabels]=useState(true),[internalHeat,setInternalHeat]=useState(false);
  const [callouts,setCallouts]=useState<Marker[]>([]);
  const [zoom,setZoom]=useState(100);
  const [available,setAvailable]=useState(true);
  const heat=heatmapMode??internalHeat;
  const net=useMemo(originalGeometry,[]);
  const positions=useMemo(()=>spreadBrainNodePositions(profile.nodes),[profile.nodes]);
  const nodes=useMemo(()=>profile.nodes.filter(n=>n.significance==="Core"||n.id===selectedNode?.id||activeCategory==="All patterns"||n.category===activeCategory),[profile.nodes,activeCategory,selectedNode?.id]);
  const selected=selectedNode?.id;
  const maxCitations=Math.max(1,...profile.nodes.map(n=>n.citations));
  const maxConnections=Math.max(1,...profile.nodes.map(n=>n.connections.length));
  const weights=useMemo(()=>nodes.map(n=>({point:positions.get(n.id)??n,weight:Math.min(1,n.citations/maxCitations*.65+n.connections.length/maxConnections*.35)})),[nodes,positions,maxCitations,maxConnections]);
  const palette=useMemo(()=>{
    const colors=["#8e929c","#37c9e8","#47dd90","#f8b24d","#ff695b","#fff1dd"];
    const focus=selected?positions.get(selected):undefined;
    const colorAt=(x:number,y:number,z:number)=>{
      if(focus&&Math.hypot(x-focus.x,y-focus.y,z-focus.z)<.43)return 4;
      if(!heat)return 0;
      let sum=0;
      for(const p of weights){const d=(x-p.point.x)**2+(y-p.point.y)**2+(z-p.point.z)**2;if(d<1.15)sum+=p.weight*Math.exp(-d*4);}
      return clamp(Math.floor(sum*3),0,5);
    };
    const segments=(arr:Float32Array,stride:number)=>{
      const groups:number[][]=Array.from({length:6},()=>[]);
      for(let i=0;i+5<arr.length;i+=6*stride){
        const c=colorAt((arr[i]+arr[i+3])*.5,(arr[i+1]+arr[i+4])*.5,(arr[i+2]+arr[i+5])*.5);
        groups[c].push(i);
      }
      return groups;
    };
    return {colors,core:segments(net.coreLinePositions,2),inner:segments(net.innerLinePositions,3),halo:segments(net.haloLinePositions,2)};
  },[net,heat,weights,positions,selected]);
  const state=useRef({nodes,positions,selectedNode,autoRotate,visualStyle,reducedMotion,labels,heat,palette,onSelectNode,presentation});
  state.current={nodes,positions,selectedNode,autoRotate,visualStyle,reducedMotion,labels,heat,palette,onSelectNode,presentation};
  useEffect(()=>{dirty.current=true},[nodes,positions,selectedNode,autoRotate,visualStyle,reducedMotion,labels,heat,palette,presentation]);
  const reset=()=>{camera.current=initialCamera();setZoom(100);dirty.current=true};
  useEffect(()=>{reset()},[resetCameraTrigger]);
  function zoomBy(factor:number){camera.current.zoom=clamp(camera.current.zoom*factor,.42,2.8);setZoom(Math.round(camera.current.zoom*100));dirty.current=true;}
  useEffect(()=>{
    const el=canvas.current,container=host.current;
    if(!el||!container)return;
    const ctx=el.getContext("2d",{alpha:true});
    if(!ctx){setAvailable(false);return;}
    let width=1,height=1,frame=0,previous=0,lastDraw=0;
    const resize=()=>{
      width=Math.max(1,container.clientWidth);height=Math.max(1,container.clientHeight);
      const scale=Math.min(window.devicePixelRatio||1,1.5);
      el.width=Math.round(width*scale);el.height=Math.round(height*scale);
      ctx.setTransform(scale,0,0,scale,0,0);dirty.current=true;
    };
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(resize):undefined;
    observer?.observe(container);window.addEventListener("resize",resize);resize();
    const render=()=>{
      const s=state.current,c=camera.current;
      const light=s.visualStyle==="light-stencil",warm=s.visualStyle==="adobe-glow";
      const sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch);
      const distance=6.35*Math.max(1,1.05/(width/height))/c.zoom;
      const focal=height*.5/Math.tan(Math.PI/10);
      const project=(x:number,y:number,z:number):Point=>{
        const rx=x*cy+z*sy,rz=-x*sy+z*cy;
        const ry=y*cp-rz*sp,depth=y*sp+rz*cp;
        const scale=focal/Math.max(.3,distance-depth);
        return {x:width*.5+c.x+rx*scale,y:height*.5+c.y-ry*scale,z:depth};
      };
      ctx.clearRect(0,0,width,height);
      if(!s.presentation){ctx.fillStyle=light?"#f8f9fa":"#030304";ctx.fillRect(0,0,width,height);}
      ctx.globalCompositeOperation=light?"source-over":"lighter";
      const drawLines=(arr:Float32Array,groups:number[][],alpha:number)=>{
        for(let g=0;g<groups.length;g++){
          ctx.beginPath();
          for(const i of groups[g]){
            const a=project(arr[i],arr[i+1],arr[i+2]),b=project(arr[i+3],arr[i+4],arr[i+5]);
            ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
          }
          ctx.lineWidth=g===0?.58:.85;
          ctx.strokeStyle=g===0?(light?"#334155":warm?"#f1d8a5":"#bfc3ce"):s.palette.colors[g];
          ctx.globalAlpha=alpha*(g===0?1:1.6);ctx.stroke();
        }
      };
      drawLines(net.haloLinePositions,s.palette.halo,.07);
      drawLines(net.innerLinePositions,s.palette.inner,.08);
      drawLines(net.coreLinePositions,s.palette.core,.25);
      ctx.fillStyle=light?"#334155":warm?"#fbe6c0":"#f5f5ff";ctx.globalAlpha=.66;
      for(let i=0;i<net.surfacePositions.length;i+=3){
        const p=project(net.surfacePositions[i],net.surfacePositions[i+1],net.surfacePositions[i+2]);
        const radius=p.z>0?1.15:.65;ctx.fillRect(p.x,p.y,radius,radius);
      }
      ctx.globalAlpha=.24;
      for(let i=0;i<net.haloPositions.length;i+=6){const p=project(net.haloPositions[i],net.haloPositions[i+1],net.haloPositions[i+2]);ctx.fillRect(p.x,p.y,1,1);}
      ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
      const projected=s.nodes.map(node=>{
        const pos=s.positions.get(node.id)??node;
        const p=project(pos.x,pos.y,pos.z);
        return {...p,node,selected:node.id===s.selectedNode?.id,connected:!!s.selectedNode&&(s.selectedNode.connections.includes(node.id)||node.connections.includes(s.selectedNode.id))};
      });
      const byId=new Map(projected.map(p=>[p.node.id,p]));
      const seen=new Set<string>();
      for(const a of projected)for(const id of a.node.connections){
        const b=byId.get(id);if(!b)continue;
        const key=[a.node.id,id].sort().join("|");if(seen.has(key))continue;seen.add(key);
        const active=a.selected||b.selected;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        ctx.setLineDash(a.node.connectionKinds?.[id]==="same_source"?[3,4]:[]);
        ctx.strokeStyle=active?"#f0a166":light?"#52677b":"#a4b7ce";
        ctx.globalAlpha=active?.9:.18;ctx.lineWidth=active?1.5:.65;ctx.stroke();
      }
      ctx.setLineDash([]);ctx.globalAlpha=1;
      for(const p of projected.sort((a,b)=>a.z-b.z)){
        const r=p.selected?5:p.node.significance==="Core"?4:2.8;
        ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
        ctx.fillStyle=p.selected?"#f9a35d":p.connected?"#ffc78c":light?"#475569":"#fff";
        ctx.shadowColor=p.selected?"#ff7e32":"#d8e8ff";ctx.shadowBlur=p.selected?13:5;ctx.fill();
      }
      ctx.shadowBlur=0;
      markers.current=projected;
      const ranked=projected.filter(p=>p.x>28&&p.x<width-28&&p.y>58&&p.y<height-35).sort((a,b)=>Number(b.selected)-Number(a.selected)||Number(b.node.significance==="Core")-Number(a.node.significance==="Core")||Number(b.connected)-Number(a.connected)||b.node.citations-a.node.citations);
      const spaced:Marker[]=[];
      const limit=Math.max(4,Math.min(18,Math.floor(width*height/17000)));
      if(s.labels)for(const p of ranked){
        if(spaced.length>=limit)break;
        if(p.selected||!spaced.some(a=>Math.abs(a.x-p.x)<108&&Math.abs(a.y-p.y)<42))spaced.push(p);
      }
      setCallouts(spaced);
    };
    const animate=(time:number)=>{
      const s=state.current;
      if(s.autoRotate&&!s.reducedMotion&&pointers.size===0){camera.current.yaw+=Math.min(.1,(time-(previous||time))/1000)*.14;dirty.current=true;}
      previous=time;
      if(dirty.current&&time-lastDraw>40){dirty.current=false;lastDraw=time;render();}
      frame=requestAnimationFrame(animate);
    };
    const pointers=new Map<number,{x:number;y:number}>();
    let start={x:0,y:0},moved=false;
    const down=(e:PointerEvent)=>{
      el.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pointers.size===1){start={x:e.clientX,y:e.clientY};moved=false;}else moved=true;
    };
    const move=(e:PointerEvent)=>{
      const p=pointers.get(e.pointerId);if(!p)return;
      const next={x:e.clientX,y:e.clientY},dx=next.x-p.x,dy=next.y-p.y;
      if(Math.hypot(next.x-start.x,next.y-start.y)>5)moved=true;
      const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
      if(other){const old=Math.hypot(p.x-other.x,p.y-other.y),now=Math.hypot(next.x-other.x,next.y-other.y);if(old>8&&now>8)zoomBy(now/old);camera.current.x+=dx*.5;camera.current.y+=dy*.5;}
      else if(e.shiftKey||e.buttons===2){camera.current.x+=dx;camera.current.y+=dy;}
      else{camera.current.yaw+=dx*.009;camera.current.pitch=clamp(camera.current.pitch+dy*.009,-1.5,1.5);}
      pointers.set(e.pointerId,next);dirty.current=true;
    };
    const up=(e:PointerEvent)=>{
      if(!moved&&e.type==="pointerup"&&pointers.size===1){
        const rect=el.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
        const hit=markers.current.map(p=>({p,d:Math.hypot(x-p.x,y-p.y)})).filter(p=>p.d<19).sort((a,b)=>a.d-b.d||b.p.z-a.p.z)[0];
        if(hit)state.current.onSelectNode(hit.p.node);
      }
      pointers.delete(e.pointerId);
    };
    const wheel=(e:WheelEvent)=>{e.preventDefault();zoomBy(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-180,180)*.0015));};
    const context=(e:Event)=>e.preventDefault();
    el.addEventListener("pointerdown",down);el.addEventListener("pointermove",move);el.addEventListener("pointerup",up);el.addEventListener("pointercancel",up);el.addEventListener("lostpointercapture",up);
    container.addEventListener("wheel",wheel,{passive:false});el.addEventListener("contextmenu",context);
    frame=requestAnimationFrame(animate);
    return()=>{cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener("resize",resize);el.removeEventListener("pointerdown",down);el.removeEventListener("pointermove",move);el.removeEventListener("pointerup",up);el.removeEventListener("pointercancel",up);el.removeEventListener("lostpointercapture",up);container.removeEventListener("wheel",wheel);el.removeEventListener("contextmenu",context);};
  },[net]);
  const light=visualStyle==="light-stencil";
  const button="inline-flex min-h-9 items-center justify-center gap-1 border px-2 text-xs font-mono "+(light?"border-zinc-300 bg-white/90 text-zinc-900":"border-white/20 bg-zinc-950/90 text-white");
  return <div ref={host} data-brain-engine="anatomical-software" className="relative h-full w-full overflow-hidden overscroll-contain select-none" aria-label="Original anatomical wireframe brain">
    <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing" aria-label="Interactive anatomical brain" />
    {!available&&<p className="absolute inset-0 grid place-items-center p-4 text-sm">Your browser cannot draw the brain. Select a pattern in the report below.</p>}
    {callouts.map(p=><button key={p.node.id} type="button" onClick={()=>onSelectNode(p.node)} aria-pressed={p.selected} title={p.node.fullTitle??p.node.label} className={"absolute z-10 max-w-[118px] -translate-x-1/2 -translate-y-1/2 truncate border px-2 py-1 text-[10px] font-mono "+(p.selected?"border-[#f9a35d] bg-[#2c170b] text-[#ffe1c7]":light?"border-zinc-400 bg-white/90 text-zinc-800":"border-zinc-500 bg-black/80 text-white")} style={{left:p.x,top:p.y}}>{p.node.label}</button>)}
    {!presentation&&<><div className="absolute left-2 right-2 top-2 z-20 flex flex-wrap items-center gap-1">
      <button type="button" className={button} aria-label="Zoom anatomical brain in" onClick={()=>zoomBy(1.18)}><Plus size={14}/></button>
      <button type="button" className={button} aria-label="Zoom anatomical brain out" onClick={()=>zoomBy(1/1.18)}><Minus size={14}/></button>
      <button type="button" className={button} onClick={reset}><Maximize2 size={14}/>Fit graph</button>
      <button type="button" className={button} aria-pressed={heat} onClick={()=>onToggleHeatmap?onToggleHeatmap():setInternalHeat(v=>!v)}><Activity size={14}/>Toggle evidence density</button>
      <button type="button" className={button} aria-label="Toggle anatomical brain labels" aria-pressed={labels} onClick={()=>setLabels(v=>!v)}>{labels?<Eye size={14}/>:<EyeOff size={14}/>}</button>
      <span className={button} aria-label="Anatomical brain zoom">{zoom}%</span>
    </div>{heat&&<div className={"absolute bottom-8 left-2 z-10 max-w-[calc(100%-1rem)] border p-2 text-[10px] font-mono "+(light?"border-zinc-300 bg-white/90 text-zinc-900":"border-white/20 bg-black/90 text-white")}><p>DOCUMENTED EVIDENCE DENSITY</p><div className="mt-1 h-2 w-48 max-w-full bg-gradient-to-r from-zinc-500 via-cyan-400 via-green-400 via-amber-400 to-red-500"/><p className="mt-1">Illustrative overlay · not measured activity</p></div>}</>}
    <p className={"pointer-events-none absolute inset-x-2 bottom-2 text-center text-[10px] "+(light?"text-zinc-600":"text-zinc-400")}>Drag to orbit · pinch to zoom · two-finger drag to pan · tap a node</p>
  </div>;
}

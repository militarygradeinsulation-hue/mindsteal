import { useEffect, useMemo, useRef } from "react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { buildThinkingGraph } from "@/lib/mindprint/thinking-graph";
import { zonesFor, type ZoneId } from "@/lib/mindprint/brain-zones";

const categories: Record<string,string> = { thinking:"think", decisions:"decisions", trust:"trust", drivers:"drivers", friction:"friction", hypotheses:"hypotheses", situations:"events" };
// Each node goes to the region its own words or layer name (brain-zones.ts), never a rotating slot.
const REGION: Record<ZoneId,string> = { decide:"prefrontal", plan:"frontal", act:"motor", speak:"frontal", understand:"temporal", evidence:"parietal", remember:"temporal", feel:"limbic", social:"parietal", observe:"occipital", doubt:"cingulate" };
export function ThinkingBrain3D({mp,model}:{mp:Mindprint;model:Model}) {
  const frame=useRef<HTMLIFrameElement>(null);
  const graph=useMemo(()=>buildThinkingGraph(mp,model),[mp,model]);
  const payload=useMemo(()=>{
    const root="core:"+mp.id;
    const nodes=graph.graph.nodes.filter(n=>n.id!==root).map((n,i)=>{
      const d=graph.details[n.id];
      return {id:n.id,label:d.label,category:categories[d.layer]||"think",region:REGION[zonesFor(d.label+" "+(d.interpretation??""),d.layer)[0].id],confidence:d.confidence==null?0:Math.max(0,Math.min(1,d.confidence/100)),summary:d.interpretation,evidence:d.citations.map(c=>({quote:c.excerpt,source:c.source,url:c.url})),questions:d.whatWouldChange?[d.whatWouldChange]:[]};
    });
    const ids=new Set(nodes.map(n=>n.id));
    return {core:{label:"Thinking Core",overview:graph.details[root]?.interpretation||"",questions:graph.unknowns},nodes,links:graph.graph.edges.filter(e=>e.id.startsWith("shared:")&&ids.has(e.a)&&ids.has(e.b)).map(e=>[e.a,e.b])};
  },[graph,mp.id]);
  useEffect(()=>{
    const target=frame.current;
    const send=()=>target?.contentWindow?.postMessage({type:"mindprint:data",payload},window.location.origin);
    const receive=(e:MessageEvent)=>{if(e.origin===window.location.origin&&e.source===target?.contentWindow&&e.data?.type==="mindprint:ready")send();};
    window.addEventListener("message",receive);
    target?.addEventListener("load",send);
    send();
    return ()=>{window.removeEventListener("message",receive);target?.removeEventListener("load",send);};
  },[payload]);
  return <iframe ref={frame} title="Interactive Mindprint thinking pattern graph" src="/mindprint-brain-3d.html" className="w-full min-h-[680px] rounded-lg border border-white/15 bg-black" sandbox="allow-scripts allow-same-origin" loading="lazy" />;
}

import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BRAIN_CATEGORIES, buildNeuralPathData } from "@/lib/mindprint/brain-network/from-thinking-graph";
import type { MindprintNode, MindprintProfile } from "@/lib/mindprint/brain-network/types";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";

const BrainCanvas = lazy(() => import("./brain-network/BrainCanvas").then(module => ({ default: module.BrainCanvas })));
// The public scene is a navigation map of existing lenses, never private profile data.
const lensProfile: MindprintProfile = {
  id: "mindprint-lenses", name: "MINDPRINT", role: "Evidence lenses", title: "MINDPRINT", subtitle: "Professional communication intelligence",
  coreOverview: "We don't tell you who someone is. We show you the patterns behind how they appear to think, communicate, and decide.", unlockedQuestions: [],
  nodes: BRAIN_CATEGORIES.map(({category}, index) => ({id: "lens:"+index,label: category,category,
    x: Math.cos(index*2.4), y: Math.sin(index*2.4)*.7, z: .5, significance: "Medium", description: category,
    citations: 0, connections: []})),
};

export function HomepageBrain({mp,model}:{mp?:Mindprint;model?:Model}) {
  const neural = useMemo(() => mp && model ? buildNeuralPathData(mp,model) : null, [mp,model]);
  const profile = neural?.profile ?? lensProfile;
  const [selectedId,setSelectedId] = useState<string|null>(null);
  const [ready,setReady] = useState<boolean|null>(null);
  const [rotate,setRotate] = useState(true);
  useEffect(() => {
    try { const ctx=document.createElement("canvas").getContext("webgl2");setReady(Boolean(ctx));ctx?.getExtension("WEBGL_lose_context")?.loseContext(); }
    catch {setReady(false);}
  },[]);
  const selected = profile.nodes.find(node=>node.id===selectedId) ?? null;
  const detail = selected && neural ? neural.evidence.details[selected.id] : null;
  const links = selected && neural ? neural.linked[selected.id] ?? [] : [];
  const focus = (node:MindprintNode|null) => {setSelectedId(node?.id ?? null);if(node)setRotate(false);};
  return <section className="intelligence-ledger homepage-brain relative isolate overflow-hidden border-b border-line" aria-label="MINDPRINT interactive brain">
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 px-5 pt-6 sm:px-8 sm:pt-8">
      <p className="text-xs text-primary">AETHERIS / MINDPRINT</p>
      <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">MINDPRINT</h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">{mp ? mp.subject.name+" · source-grounded intelligence" : "The patterns behind how we appear to think, communicate, and decide."}</p>
    </div>
    <div className="homepage-brain-scene" aria-label="Interactive 3D brain scene">
      {ready ? <Suspense fallback={<p className="pt-48 text-center text-sm text-muted-foreground">Preparing MINDPRINT…</p>}>
        <BrainCanvas profile={profile} selectedNode={selected} onSelectNode={focus} activeCategory="All patterns" autoRotate={rotate}
          visualStyle="adobe-glow" heatmapMode={false} resetCameraTrigger={0} presentationMode/>
      </Suspense> : <p className="pt-48 text-center text-sm text-muted-foreground">{ready===null ? "Preparing MINDPRINT…" : "3D unavailable on this device. Evidence lenses remain available below."}</p>}
    </div>
    <div className="relative z-20 space-y-3 border-t border-line px-5 py-4 sm:px-8">
      <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">{selected?.fullTitle || selected?.label || (mp ? "Evidence network" : "Professional evidence lenses")}</h2>
        <Button variant="ghost" size="icon" title={rotate ? "Pause rotation" : "Resume rotation"} aria-label={rotate ? "Pause brain rotation" : "Resume brain rotation"} onClick={()=>setRotate(value=>!value)}>{rotate?<Pause/>:<Play/>}</Button>
      </div>
      {detail ? <><p className="text-sm leading-6 text-muted-foreground">{detail.interpretation}</p><p className="text-xs text-muted-foreground">{detail.evidenceCount} cited excerpts · {detail.sourceCount} sources{detail.confidence!==null ? " · Evidence confidence "+detail.confidence+"/100" : ""}</p>
        {detail.citations.slice(0,2).map(citation=><blockquote key={citation.key} className="border-l border-primary pl-3 text-xs leading-5">{citation.excerpt}<p className="mt-1 text-muted-foreground">{citation.source}</p></blockquote>)}
        <div className="flex flex-wrap gap-2">{links.map(link=><Button variant="link" key={link.edgeId} onClick={()=>setSelectedId(link.id)} className="h-auto whitespace-normal px-0 text-left normal-case tracking-normal">{neural?.evidence.details[link.id]?.label} <ArrowRight/></Button>)}</div>
        {!links.length&&<p className="text-xs text-muted-foreground">No shared quoted passage or source-document connections recorded for this node.</p>}
      </> : <p className="text-xs leading-5 text-muted-foreground">{mp ? "Select a sourced pattern to see its citations and connected records." : "Illustrative lens map, not measured brain activity. No person-specific evidence or connections are loaded on this public screen."}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Brain lens navigation">{profile.nodes.map(node=><Button key={node.id} variant="link" className="h-auto max-w-full whitespace-normal px-0 py-1 text-xs normal-case tracking-normal" aria-pressed={selected?.id===node.id} onClick={()=>focus(node)}>{node.label}</Button>)}</div>
      {!mp && <Button asChild variant="link" className="px-0"><Link to="/scan">Create a Mindprint <ArrowRight/></Link></Button>}
    </div>
  </section>;
}
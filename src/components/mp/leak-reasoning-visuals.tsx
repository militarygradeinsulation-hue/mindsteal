import { useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";
import { Activity, ArrowRight, ChartNoAxesCombined, Network, SearchCheck } from "lucide-react";
import type { LeakReasoningItem } from "@/lib/mindprint/leak-reasoning";

const PANEL = "min-w-0 border border-line bg-panel-2 p-3 sm:p-4";
const LABEL = "font-mono text-[10px] uppercase tracking-wider text-fg-muted";
const usd=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(n);
const short=(s:string,n=30)=>s.length>n?s.slice(0,n-1)+"…":s;
type Point={id:string;name:string;overlaps:number;gaps:number;quotes:number;assessment:LeakReasoningItem["assessment"];estimatedLow?:number;estimatedHigh?:number;};
export function leakChartPoints(items:LeakReasoningItem[]):Point[] {
  return items.map(i=>({
    id:i.id,name:i.issue,overlaps:i.evidence.length,gaps:i.blindSpots.length,quotes:i.reportEvidence.length,
    assessment:i.assessment,
    ...(i.estimatedLow!==undefined&&Number.isFinite(i.estimatedLow)?{estimatedLow:i.estimatedLow}:{}),
    ...(i.estimatedHigh!==undefined&&Number.isFinite(i.estimatedHigh)?{estimatedHigh:i.estimatedHigh}:{}),
  }));
}
export function LeakReasoningVisuals({items,selectedId,onSelect}:{
  items:LeakReasoningItem[];selectedId:string|null;onSelect:(id:string)=>void;
}) {
  const [metric,setMetric]=useState<"overlaps"|"gaps"|"quotes">("overlaps");
  const points=useMemo(()=>leakChartPoints(items),[items]);
  const ranked=useMemo(()=>[...points].sort((a,b)=>b[metric]-a[metric]).slice(0,14),[points,metric]);
  const estimates=useMemo(()=>points.filter(p=>p.estimatedLow!==undefined||p.estimatedHigh!==undefined).slice(0,10),[points]);
  const selected=items.find(i=>i.id===selectedId)||items[0];
  const amountMax=Math.max(1,...estimates.map(p=>Math.max(p.estimatedLow??0,p.estimatedHigh??0)));
  if(!items.length)return null;
  return <div className="space-y-4" aria-label="Interactive Leak Reasoning visual intelligence">
    <div className="flex flex-wrap items-center gap-2"><ChartNoAxesCombined className="h-5 w-5 text-amber"/>
      <h4 className="text-lg font-semibold">Leak Intelligence · Visual Analysis</h4>
      <span className="text-xs text-fg-muted">Select any issue to inspect its evidence</span>
    </div>
    <div className="grid min-w-0 gap-3 xl:grid-cols-2">
      <section className={PANEL}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div><p className={LABEL}>01 / Issue comparison</p><h5 className="mt-1 text-sm font-semibold">Source support by reported issue</h5></div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Select chart metric">
            {([{key:"overlaps",label:"Text matches"},{key:"gaps",label:"Evidence gaps"},{key:"quotes",label:"Report quotes"}] as const).map(m=>
              <button key={m.key} type="button" aria-pressed={metric===m.key} onClick={()=>setMetric(m.key)}
                className={"border px-2 py-1 text-[11px] "+(metric===m.key?"border-amber bg-amber/10 text-amber":"border-line text-fg-muted")}>{m.label}</button>)}
          </div>
        </div>
        <div style={{height:Math.min(600,Math.max(260,ranked.length*37+50))}} aria-label={metric+" per reported issue"}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={ranked.map(p=>({...p,label:short(p.name,26)}))} layout="vertical" margin={{top:5,right:22,bottom:5,left:4}}>
              <CartesianGrid stroke="#44403c" strokeDasharray="2 6" horizontal={false}/>
              <XAxis type="number" allowDecimals={false} tick={{fill:"#a8a29e",fontSize:11}}/>
              <YAxis dataKey="label" type="category" width={122} tick={{fill:"#d6d3d1",fontSize:11}}/>
              <Tooltip contentStyle={{background:"#161616",color:"#f5f5f4",border:"1px solid #8b5e3c"}} formatter={(value:number)=>[value,"Count"]} labelFormatter={(_,payload)=>payload?.[0]?.payload?.name||""}/>
              <Bar dataKey={metric} radius={[0,2,2,0]} maxBarSize={18} onClick={point=>{if(point?.id)onSelect(point.id);}}>
                {ranked.map(point=><Cell key={point.id} cursor="pointer" fill={point.id===selectedId?"#fbbf24":point.assessment==="documented_overlap"?"#b97845":"#78716c"}/>)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-fg-muted">Counts of matching excerpts, missing proof, or report quotations. Not a measure of responsibility or leak severity.</p>
      </section>
      <section className={PANEL}>
        <p className={LABEL}>02 / Evidence landscape</p>
        <h5 className="mt-1 text-sm font-semibold">Profile matches vs. unverified links</h5>
        <div className="mt-3 h-[305px]" aria-label="Scatter plot of text matches and verification gaps">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{top:10,right:18,bottom:24,left:0}}>
              <CartesianGrid stroke="#44403c" strokeDasharray="3 5"/>
              <XAxis type="number" dataKey="overlaps" name="Person source matches" allowDecimals={false} tick={{fill:"#a8a29e",fontSize:11}} label={{value:"Matched excerpts",position:"insideBottom",offset:-14,fill:"#a8a29e",fontSize:11}}/>
              <YAxis type="number" dataKey="gaps" name="Open verification gaps" allowDecimals={false} tick={{fill:"#a8a29e",fontSize:11}} width={28}/>
              <Tooltip cursor={{strokeDasharray:"3 4"}} content={({active,payload})=>active&&payload?.length?
                <div className="max-w-[230px] border border-amber/60 bg-zinc-950 p-2 text-xs text-white">
                  <p className="font-semibold">{payload[0].payload.name}</p>
                  <p>{payload[0].payload.overlaps} matching excerpts · {payload[0].payload.gaps} gaps</p>
                </div>:null}/>
              <Scatter data={points} onClick={point=>{if(point?.id)onSelect(point.id);}}>
                {points.map(p=><Cell key={p.id} cursor="pointer" fill={p.id===selectedId?"#fbbf24":p.assessment==="documented_overlap"?"#b97845":"#78716c"}/>)}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <p className="text-xs text-fg-muted">Each dot represents one Golden Report issue. Higher means more outstanding verification work, not a higher probability of loss.</p>
      </section>
    </div>
    <section className={PANEL}>
      <div className="flex flex-wrap items-center gap-2"><Network className="h-4 w-4 text-amber"/>
        <div><p className={LABEL}>03 / Connection reasoning</p><h5 className="text-sm font-semibold">Report finding → matching evidence → verification</h5></div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] md:items-stretch">
        <div className="border border-amber/40 bg-black/30 p-3">
          <p className={LABEL}>Golden Report / observed issue</p>
          <p className="mt-2 text-sm font-semibold">{selected?.issue||"Select an issue"}</p>
          <p className="mt-2 text-xs text-fg-muted">{selected?.reportName} · {selected?.company}</p>
          <p className="mt-2 text-xs text-fg-muted">{selected?.reportEvidence.length||0} attached report source quotes</p>
        </div>
        <ArrowRight className="mx-auto hidden h-5 w-5 self-center text-amber md:block"/><div className="border border-line bg-black/30 p-3">
          <p className={LABEL}>Documented text connections</p>
          <p className="mt-2 font-mono text-3xl tabular-nums">{selected?.evidence.length||0}</p>
          <p className="mt-1 text-xs text-fg-muted">{selected?.evidence.length?"Similar professional source terminology, not evidence of causation.":"No attributable text overlap found."}</p>
          {selected?.evidence.length?<p className="mt-2 line-clamp-3 text-xs text-amber">{[...new Set(selected.evidence.flatMap(e=>e.sharedTerms))].slice(0,8).join(" · ")}</p>:null}
        </div>
        <ArrowRight className="mx-auto hidden h-5 w-5 self-center text-amber md:block"/><div className="border border-line bg-black/30 p-3">
          <p className={LABEL}>Investigation / missing proof</p>
          <p className="mt-2 font-mono text-3xl tabular-nums">{selected?.blindSpots.length||0}</p>
          <p className="mt-1 text-xs text-fg-muted">Verification steps remain before making any statement of cause, ownership, or financial effect.</p>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs text-fg-muted"><SearchCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber"/>This is a research connection map, not a proven causal chain. Select any bar or scatter point to change the focus.</p>
    </section>
    {estimates.length>0&&<section className={PANEL}>
      <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-amber"/><div><p className={LABEL}>04 / Financial exposure stated by uploaded reports</p><h5 className="text-sm font-semibold">Reported annual estimate ranges · unverified</h5></div></div>
      <div className="mt-4 space-y-3">
        {estimates.map(p=><button key={p.id} type="button" onClick={()=>onSelect(p.id)} className={"block w-full border p-3 text-left "+(selectedId===p.id?"border-amber":"border-line hover:border-amber/50")}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-semibold">{short(p.name,75)}</span><span className="text-amber">{p.estimatedLow!==undefined?usd(p.estimatedLow):"Low unknown"} – {p.estimatedHigh!==undefined?usd(p.estimatedHigh):"High unknown"}</span></div>
          <div className="relative mt-3 h-3 bg-zinc-800"><div className="absolute top-0 h-3 bg-amber/60" style={{left:(Math.max(0,p.estimatedLow??0)/amountMax*100)+"%",width:(Math.max(0,(p.estimatedHigh??p.estimatedLow??0)-(p.estimatedLow??0))/amountMax*100)+"%"}}/></div>
        </button>)}
      </div>
      <p className="mt-3 text-xs text-fg-muted">Only numbers explicitly present in attached Golden Reports are shown. Estimates are neither validated losses nor additive across overlapping issues.</p>
    </section>}
  </div>;
}

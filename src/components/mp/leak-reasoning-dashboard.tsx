import { useMemo, useState } from "react";
import { ArrowUpRight, Eye, FileText, Link2, ShieldAlert, ShieldCheck } from "lucide-react";
import type { LeakReasoningItem } from "@/lib/mindprint/leak-reasoning";
import { LeakReasoningVisuals } from "@/components/mp/leak-reasoning-visuals";

const CARD = "border border-line bg-panel-2 p-3 sm:p-4";
const TAG = "font-mono text-[10px] uppercase tracking-[.12em] text-fg-muted";
const plural = (n:number,word:string) => n+" "+word+(n===1?"":"s");

export function LeakReasoningDashboard({items,onClose}:{items:LeakReasoningItem[];onClose:()=>void}) {
  const [view,setView] = useState<"all"|"overlap"|"gaps">("all");
  const [selected,setSelected] = useState<string | null>(null);
  const metrics = useMemo(() => ({
    overlaps:items.filter(x=>x.assessment==="documented_overlap").length,
    gaps:items.filter(x=>x.assessment==="unconfirmed").length,
    quoted:items.filter(x=>x.reportEvidence.length>0).length,
    citations:items.reduce((n,x)=>n+x.evidence.length,0),
    themes:new Set(items.map(item => item.investigationFocus)).size,
  }),[items]);
  const priorities = [...new Set(items.map(item => item.investigationFocus))].slice(0, 3);
  const shown=items.filter(x=>view==="all"||(view==="overlap"?x.assessment==="documented_overlap":x.assessment==="unconfirmed"));
  const total=Math.max(1,items.length);
  const chosen=shown.find(x=>x.id===selected)||shown[0]||null;
  return <section className="space-y-5 border-t border-line pt-5" aria-label="Leak reasoning results" aria-live="polite">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1"><p className={TAG}>MINDPRINT / BUSINESS FORENSICS</p>
        <h3 className="text-xl font-semibold">Leak Reasoning</h3>
        <p className="max-w-2xl text-sm text-fg-muted">Investigate specific business failure modes, missing decision records, measurable consequences and competing explanations. Professional source overlap is a lead, never proof of responsibility.</p>
      </div>
      <button type="button" className="min-h-10 border border-line px-3 py-2 text-xs hover:border-amber" onClick={onClose}>Minimize analysis</button>
    </div>
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Documented evidence summary">
      {[
        {label:"Report issues",value:items.length,icon:FileText},
        {label:"Source overlaps",value:metrics.overlaps,icon:Link2},
        {label:"Unmatched issues",value:metrics.gaps,icon:ShieldAlert},
        {label:"Profile citations",value:metrics.citations,icon:ShieldCheck},
      ].map(row=><div key={row.label} className={CARD}>
        <row.icon className="mb-2 h-4 w-4 text-amber" aria-hidden="true"/>
        <p className="font-mono text-2xl tabular-nums">{row.value}</p><p className={TAG}>{row.label}</p>
      </div>)}
    </div>
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className={CARD}>
        <p className={TAG}>Evidence coverage · issue counts, not accuracy</p>
        <div className="mt-4 flex h-4 w-full overflow-hidden bg-black/40" role="img" aria-label={metrics.overlaps+" of "+items.length+" issues have overlapping professional source text; "+metrics.gaps+" have no match"}>
          <span className="bg-amber" style={{width:(metrics.overlaps/total*100)+"%"}}/>
          <span className="bg-zinc-600" style={{width:(metrics.gaps/total*100)+"%"}}/>
        </div>
        <div className="mt-4 space-y-3">
          {[
            {label:"Overlapping source passages",value:metrics.overlaps,bar:"bg-amber"},
            {label:"No attributable overlap",value:metrics.gaps,bar:"bg-zinc-500"},
            {label:"Company findings with source excerpts",value:metrics.quoted,bar:"bg-stone-400"},
          ].map(x=><div key={x.label}>
            <div className="mb-1 flex justify-between gap-2 text-xs"><span>{x.label}</span><span className="tabular-nums text-fg-muted">{x.value}/{items.length}</span></div>
            <div className="h-1.5 bg-black/50"><div className={"h-full "+x.bar} style={{width:(x.value/total*100)+"%"}}/></div>
          </div>)}
        </div>
      </div>
      <div className={CARD}>
        <p className={TAG}>Investigation priorities</p>
        <p className="mt-3 font-mono text-2xl tabular-nums">{metrics.themes}</p>
        <p className="text-xs text-fg-muted">Distinct investigation themes in these report issues. Each opens concrete verification questions and records to check.</p>
        <ul className="mt-3 space-y-2 text-xs text-fg-muted">
          {priorities.map(focus => <li key={focus} className="flex gap-2"><Eye className="h-4 w-4 shrink-0 text-amber"/>{focus}</li>)}
        </ul>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter leak reasoning issues">
      {[
        {key:"all",text:"All issues",count:items.length},
        {key:"overlap",text:"Evidence overlaps",count:metrics.overlaps},
        {key:"gaps",text:"Missing links",count:metrics.gaps},
      ].map(x=><button key={x.key} type="button" aria-pressed={view===x.key}
        className={"min-h-10 border px-3 py-2 text-xs "+(view===x.key?"border-amber bg-amber/10 text-amber":"border-line text-fg-muted")}
        onClick={()=>{setView(x.key as typeof view);setSelected(null)}}>{x.text} <span className="ml-1 tabular-nums">{x.count}</span></button>)}
    </div>
    <p className="text-xs text-fg-muted" role="status">{view==="all"?"Showing all report issues":view==="overlap"?"Showing evidence overlaps":"Showing missing evidence links"} · {shown.length} of {items.length} findings</p>
    <LeakReasoningVisuals items={shown} selectedId={chosen?.id ?? null} onSelect={id => setSelected(id)} />
    {items.length===0 && <p className="border border-line p-4 text-sm text-fg-muted">No structured report findings were available to compare. Expand the attached Golden Report to inspect what was imported.</p>}
    {items.length>0 && <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(230px,.8fr)_minmax(0,1.6fr)]">
      <div className="max-h-[680px] space-y-2 overflow-y-auto" aria-label="Findings to examine">
        {shown.map((item,i)=><button key={item.id} type="button" onClick={()=>setSelected(item.id)} aria-pressed={chosen?.id===item.id}
          className={"w-full border p-3 text-left transition-colors "+(chosen?.id===item.id?"border-amber bg-amber/10":"border-line bg-panel-2 hover:border-amber/50")}>
          <p className={TAG}>Issue {i+1} · {item.isUnstructuredPdfExcerpt?"PDF research lead":item.assessment==="documented_overlap"?"Specific source overlap":"Needs verification"}</p>
          <p className="mt-1 line-clamp-2 text-sm font-semibold">{item.issue}</p>
          <div className="mt-2 flex gap-3 text-xs text-fg-muted">
            <span>{plural(item.evidence.length,"person source")}</span>
            <span>{plural(item.blindSpots.length,"verification gap")}</span>
          </div>
        </button>)}
        {shown.length===0 && <p className="p-3 text-sm text-fg-muted">Nothing in this category. Switch to All issues.</p>}
      </div>
      {chosen && <article key={chosen.id} className={CARD+" min-w-0 space-y-4"} aria-label={"Evidence for "+chosen.issue}>
        <div className="space-y-1"><p className={TAG}>{chosen.reportName} · {chosen.company}</p>
          <h4 className="text-lg font-semibold">{chosen.issue}</h4>
          <p className="text-xs text-amber">{chosen.isUnstructuredPdfExcerpt?"Unstructured PDF excerpt · confirm a testable claim":chosen.assessment==="documented_overlap"?"Specific wording overlap · cause not established":"No sufficiently specific person-source overlap"}</p>
        </div>
        <section><h5 className="text-sm font-semibold">{chosen.isUnstructuredPdfExcerpt?"01 / Imported PDF page text (unverified)":"01 / Reported company finding"}</h5><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">{chosen.documentedFinding||"No detailed finding was available."}</p>
          {chosen.financialExposure && <p className="mt-2 text-xs text-amber">{chosen.financialExposure}</p>}</section>
        <section><h5 className="text-sm font-semibold">02 / Why these records connect</h5><p className="mt-2 text-sm leading-relaxed text-fg-muted">{chosen.rationale}</p>
          <div className="mt-3 space-y-2">{chosen.evidence.length ? chosen.evidence.map(x=><div key={x.id} className="border-l-2 border-amber/70 bg-black/20 p-3">
            <p className="text-xs font-semibold">{x.url?.startsWith("https://")?<a href={x.url} rel="noopener noreferrer" target="_blank" className="inline-flex items-center gap-1 text-amber underline">{x.source}<ArrowUpRight className="h-3 w-3"/></a>:x.source}</p>
            <p className="mt-2 text-sm leading-relaxed">{x.excerpt}</p>
            <p className="mt-2 text-xs text-fg-muted">Shared terms: {x.sharedTerms.join(", ")}</p>
          </div>):<p className="text-sm text-fg-muted">No person-specific supporting quote was found.</p>}</div>
          <details className="mt-2 border border-line p-3"><summary className="cursor-pointer text-xs font-semibold">Company report evidence entries ({chosen.reportEvidence.length})</summary>
            <div className="mt-3 space-y-2">{chosen.reportEvidence.length?chosen.reportEvidence.map((x,i)=><blockquote key={i} className="border-l-2 border-line pl-3 text-xs leading-relaxed">{x}</blockquote>):<p className="text-xs text-fg-muted">No separate supporting records are attached to this issue. The uploaded report text appears in section 01.</p>}</div>
          </details>
        </section>
        <section className="space-y-2">
          <h5 className="text-sm font-semibold">03 / Blind spots to investigate</h5>
          <p className="text-xs leading-relaxed text-amber">Focus: {chosen.investigationFocus}</p>
          <ul className="space-y-2">{chosen.blindSpots.map((x,i)=><li key={i} className="flex gap-2 text-sm text-fg-muted"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber"/>{x}</li>)}</ul>
        </section>
        <details className="border border-line p-3"><summary className="cursor-pointer text-sm font-semibold">04 / Tests and records to confirm or disprove the cause</summary>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-fg-muted">{chosen.followUp.map((x,i)=><li key={i}>{x}</li>)}</ol>
        </details>
        <details className="border border-line p-3"><summary className="cursor-pointer text-sm font-semibold">Evidence limitations ({chosen.evidenceStatus.length})</summary>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-fg-muted">{chosen.evidenceStatus.map((x,i)=><li key={i}>{x}</li>)}</ul>
        </details>
      </article>}
    </div>}
    <p className="text-xs leading-relaxed text-fg-muted">Methodology: deterministic comparison of saved report text with sourced Mindprint passages. The charts are counts of available evidence and missing links; they are not behavioral accuracy, responsibility, causal probability, or confirmed financial loss.</p>
  </section>;
}

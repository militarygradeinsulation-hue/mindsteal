import { useMemo, useState } from "react";
import { ArrowUpRight, FileText, Link2, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LeakReasoningItem } from "@/lib/mindprint/leak-reasoning";
import { issueDisplayTitle, leakIssueCounts, resolveLeakSelection, selectLeakIssues, type LeakView } from "@/lib/mindprint/leak-intelligence";
import { LeakReasoningVisuals } from "@/components/mp/leak-reasoning-visuals";

const LABEL = "text-xs text-muted-foreground";
const FILTERS = [{key:"all",text:"All issues"},{key:"overlap",text:"Evidence overlaps"},{key:"gaps",text:"Missing links"}] as const;
export function LeakReasoningDashboard({items,onClose}:{items:LeakReasoningItem[];onClose:()=>void}) {
  const [view,setView] = useState<LeakView>("all");
  const [selected,setSelected] = useState<string | null>(null);
  const [query,setQuery] = useState("");
  const counts = useMemo(() => leakIssueCounts(items), [items]);
  const filtered = selectLeakIssues(items,view);
  const shown = filtered.filter(item => !query.trim() || [item.issue,item.documentedFinding,item.company,item.reportName,...item.pageReferences.map(String)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const chosen = resolveLeakSelection(shown,selected);
  const sources = new Set(items.flatMap(item => item.evidence.map(e => e.url || e.source))).size;
  const verified = items.filter(item => item.reportVerified).length;
  return <section className="intelligence-ledger space-y-5 border-t border-line pt-5" aria-label="Leak reasoning results">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-xs text-primary">MINDPRINT / CONNECTED INTELLIGENCE</p>
        <h3 className="mt-2 text-xl font-semibold">Person + Company Intelligence</h3>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Company findings, professional source passages and the verification links between them. Shared language is a research lead, not proof of personal fault.</p>
      </div>
      <Button variant="secondary" onClick={onClose}>Minimize analysis</Button>
    </div>
    <div className="grid grid-cols-2 gap-4 border-y border-line py-4 md:grid-cols-4" aria-label="Documented evidence summary">
      {[{label:"Report records",value:items.length,icon:FileText},{label:"Unique person sources",value:sources,icon:Link2},{label:"Report-marked verified",value:verified,icon:ShieldCheck},{label:"Issues needing verification",value:counts.gaps,icon:ShieldAlert}].map(row => <div key={row.label} className="min-w-0">
        <row.icon className="mb-2 size-4 text-primary"/><p className="font-mono text-2xl tabular-nums">{row.value}</p><p className={LABEL}>{row.label}</p>
      </div>)}
    </div>
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter leak reasoning issues">
        {FILTERS.map(filter => <Button key={filter.key} variant="secondary" aria-pressed={view===filter.key} aria-controls="leak-issue-list leak-connection-map"
          className={"h-auto min-h-11 whitespace-normal border px-3 py-2 tracking-normal " + (view===filter.key ? "border-primary bg-primary/10 text-primary" : "border-line")}
          onClick={() => {setView(filter.key);setSelected(null);}}>{filter.text} <span className="tabular-nums">{counts[filter.key]}</span></Button>)}
      </div>
      <p className={LABEL}>Evidence coverage: Missing links includes issues with incomplete verification, even when wording overlaps. Categories can overlap.</p>
      <label className="flex min-h-11 items-center gap-3 border border-line px-3 text-sm"><span className="shrink-0 text-muted-foreground">Find record</span><input aria-label="Search report issues" value={query} onChange={event=>setQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent py-2 outline-none"/></label>
      <p className="text-sm" role="status" aria-live="polite">{FILTERS.find(filter=>filter.key===view)?.text}: {shown.length} of {items.length} records{query.trim() ? " · search applied" : ""}</p>
    </div>
    <div id="leak-connection-map"><LeakReasoningVisuals items={shown} selectedId={chosen?.id ?? null} onSelect={setSelected}/></div>
    {!shown.length ? <div className="border-l-2 border-primary py-3 pl-4" role="status"><h4 className="text-sm font-semibold">{items.length ? "No records match this view" : "No structured findings available"}</h4>
      <p className="mt-2 text-sm text-muted-foreground">{view==="gaps" ? "No outstanding verification gaps were recorded for these issues. This does not establish a causal link." : view==="overlap" ? "No source-attributed person passages share enough terminology with the report records." : "The attached report has no readable findings in the current search. Review its imported text or clear the search."}</p>
      {(view!=="all"||query) && <Button variant="link" className="mt-2 px-0" onClick={()=>{setView("all");setQuery("");setSelected(null);}}>Show all issues</Button>}
    </div> : <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(240px,.85fr)_minmax(0,1.7fr)]">
      <div id="leak-issue-list" className="max-h-[680px] space-y-2 overflow-y-auto" aria-label="Findings to examine">
        {shown.map((item,index)=><Button key={item.id} variant="secondary" onClick={()=>setSelected(item.id)} aria-pressed={chosen?.id===item.id}
          className={"h-auto w-full flex-col items-start justify-start whitespace-normal border p-3 text-left normal-case tracking-normal " + (chosen?.id===item.id ? "border-primary bg-primary/10" : "border-line")}>
          <span className="text-xs font-normal text-muted-foreground">{item.recordKind==="page_excerpt" ? "Source extract · unstructured" : "Issue "+(index+1)} · {item.evidence.length ? "Wording overlap" : "No person overlap"}</span>
          <span className="w-full break-words text-sm leading-5">{issueDisplayTitle(item)}</span>
          <span className="text-xs font-normal text-muted-foreground">{item.evidence.length} passages · {item.verificationGaps.length} gaps{item.pageReferences.length ? " · p. "+item.pageReferences.join(", ") : ""}</span>
        </Button>)}
      </div>
      {chosen && <article key={chosen.id} className="min-w-0 space-y-5 border-t border-line pt-4" aria-label={"Evidence for "+chosen.issue}>
        <div><p className={LABEL}>{chosen.personName} ↔ {chosen.company || "Company not recorded"}</p><h4 className="mt-2 break-words text-lg font-semibold">{issueDisplayTitle(chosen)}</h4>
          <p className="mt-2 break-words text-xs text-muted-foreground">{chosen.reportName}{chosen.pageReferences.length ? " · Pages "+chosen.pageReferences.join(", ") : " · Page references not retained in saved data"}</p>
        </div>
        <section><h5 className="text-sm font-semibold">01 / Company finding or imported text</h5>
          <p className="mt-2 text-xs text-primary">{chosen.recordKind==="page_excerpt" ? "Literal PDF extract · not an extracted finding" : chosen.reportVerified ? "Verified flag supplied by uploaded report · not independently audited here" : "Unverified report claim"}</p>
          <p className="mt-2 text-xs text-muted-foreground">Report confidence: {chosen.reportConfidence===undefined ? "not supplied" : Math.round(chosen.reportConfidence*100)+"/100 (report supplied)"}</p>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{chosen.documentedFinding || "No detailed finding was supplied."}</p>
          {chosen.financialExposure && <p className="mt-2 text-xs text-primary">{chosen.financialExposure} · not a confirmed loss</p>}
        </section>
        <section><h5 className="text-sm font-semibold">02 / Person-source evidence · {chosen.evidence.length} passages</h5>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{chosen.rationale}</p>
          <div className="mt-3 space-y-4">{chosen.evidence.map((e,index)=><blockquote key={e.id+":"+index} className="min-w-0 border-l-2 border-primary pl-3">
            <p className="break-words text-sm leading-6">“{e.excerpt}”</p>
            <p className="mt-2 text-xs">{e.url?.startsWith("https://") ? <a href={e.url} rel="noopener noreferrer" target="_blank" className="inline-flex max-w-full items-center gap-1 text-primary underline"><span className="w-0 min-w-0 flex-1 truncate">{e.source}</span><ArrowUpRight className="size-3 shrink-0"/></a> : e.source}</p>
            <p className="mt-2 text-xs text-muted-foreground">Source evidence confidence: {Number.isFinite(e.confidence)&&e.confidence>=0&&e.confidence<=1 ? Math.round(e.confidence*100)+"/100" : "not supplied"} · not causal confidence</p>
            <p className="mt-1 text-xs text-muted-foreground">Shared wording: {e.sharedTerms.join(", ")}</p>
          </blockquote>)}</div>
          {!chosen.evidence.length && <p className="mt-2 text-sm text-muted-foreground">No supporting professional passage was found. No person-company causal connection is established.</p>}
          <details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-sm">Original Golden Report source excerpts ({chosen.reportEvidence.length})</summary>
            <div className="mt-3 space-y-3">{chosen.reportEvidence.length ? chosen.reportEvidence.map((text,index)=><blockquote key={index} className="break-words border-l border-line pl-3 text-sm leading-6">{text}</blockquote>) : <p className={LABEL}>No separate quotations supplied. The imported company text remains visible above.</p>}</div>
          </details>
        </section>
        <section><h5 className="text-sm font-semibold">03 / Causal hypothesis · not established</h5><p className="mt-2 text-sm leading-6 text-muted-foreground">{chosen.evidence.length ? "If the shared terminology reflects a process this person actually owns, their documented approach could be relevant to the company finding. Ownership, timing and operational effect remain unverified; language overlap alone does not support this cause." : "There is insufficient person-specific evidence to propose a supported causal link."}</p><p className="mt-2 text-xs text-primary">Causal confidence: not assessed. No probability is invented.</p></section>
        <section><h5 className="text-sm font-semibold">04 / Blind spots to investigate</h5><ul className="mt-3 space-y-2">{chosen.blindSpots.map((gap,index)=><li key={index} className="flex gap-2 text-sm leading-6 text-muted-foreground"><ShieldAlert className="mt-1 size-4 shrink-0 text-primary"/>{gap}</li>)}</ul></section>
        <details className="border-t border-line pt-3"><summary className="cursor-pointer text-sm font-semibold">Records that could confirm or disprove the cause</summary><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">{chosen.followUp.map((step,index)=><li key={index}>{step}</li>)}</ol></details>
        {!!chosen.recommendations.length && <section><h5 className="text-sm font-semibold">Report-supplied recommendations</h5><ul className="mt-2 list-disc space-y-2 pl-5 text-sm">{chosen.recommendations.map((text,index)=><li key={index}>{text}</li>)}</ul></section>}
      </article>}
    </div>}
    <p className="text-xs leading-5 text-muted-foreground">Deterministic comparison of saved sources only. Verified flags and confidence belong to their original records; shared wording is not a verified relationship or causal probability. No new research or paid model calls.</p>
  </section>;
}

import { useState } from "react";
import { ArrowRight, GitCompare, Search, ShieldCheck } from "lucide-react";
import { btnGhost, btnPrimary, inputCls } from "./kit";
import { comparisonNote, type ReasoningReview } from "@/lib/mindprint/adaptive-reasoning";
import { ACTION_LABELS, type WorkspaceAction } from "@/lib/mindprint/intent-workspace";
import type { ContextFinding } from "@/lib/mindprint/adaptive-context";

type Props = {
  review: ReasoningReview; topic: string; selectedRows: ContextFinding[];
  excluded: ContextFinding[]; researching: boolean;
  onRefine: (topic: string) => void; onExclude: (id: string) => void;
  onRestore: (id?: string) => void; onAction: (action: WorkspaceAction) => void;
};
const safeUrl = (value?:string) => {
  try {
    if (!value) return undefined;
    const u = new URL(value);
    return ["http:","https:"].includes(u.protocol) && !u.username && !u.password ? u.href : undefined;
  } catch {return undefined;}
};

export function ReasoningReviewPanel({review,topic,selectedRows,excluded,researching,onRefine,onExclude,onRestore,onAction}:Props) {
  const [draft,setDraft] = useState(topic);
  const recommendation = review.recommendation;
  return <section className="space-y-4 rounded border border-line-strong bg-panel p-4" aria-label="Adaptive reasoning review" data-testid="adaptive-reasoning-review">
    <div>
      <p className="eyebrow text-amber">Reasoning engine · Evidence review</p>
      <h4 className="mt-1 flex items-center gap-2 text-base font-medium"><GitCompare className="size-4 text-amber" /> What do the records establish?</h4>
      <p className="mt-1 text-xs leading-5 text-fg-muted">Review evidence gaps, compare recorded accounts and refine the selected context. The engine uses local rules, not personality predictions or a new AI request.</p>
    </div>
    <form className="flex flex-col gap-2 sm:flex-row" onSubmit={e=>{e.preventDefault();onRefine(draft.trim());}}>
      <label className="sr-only" htmlFor="reasoning-topic">Refine the professional topic</label>
      <input id="reasoning-topic" className={inputCls+" min-w-0 flex-1"} maxLength={500} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Narrow to a project, date, or documented responsibility" />
      <button type="submit" className={btnGhost+" justify-center"}><Search className="size-4"/>Refine evidence</button>
    </form>
    <p className="text-xs text-fg-muted" role="status">{review.terms.length ? review.matchedCount+" passage(s) contain specific topic keywords." : "No specific topic filter; general professional evidence is selected."} Keyword matches are retrieval clues, not semantic verification.</p>
    {review.gaps.length>0 && <div className="space-y-2">
      <h5 className="text-sm font-medium">Information gaps and review needs</h5>
      {review.gaps.slice(0,8).map(gap=><div key={gap.id} className="rounded border border-line p-3">
        <p className="text-[10px] font-mono uppercase tracking-wider text-amber">{gap.importance==="blocking"?"Evidence needed":gap.importance==="review"?"Review":"Optional"}</p>
        <p className="mt-1 text-sm font-medium">{gap.title}</p><p className="mt-1 text-xs leading-5 text-fg-muted">{gap.detail}</p>
        <p className="mt-2 text-xs">{gap.question}</p>
      </div>)}
    </div>}
    {review.comparisons.length>0 && <div className="space-y-3">
      <h5 className="text-sm font-medium">Compare recorded accounts</h5>
      <p className="text-xs text-fg-muted">{comparisonNote}</p>
      {review.comparisons.map((c,i)=><div key={i} className="rounded border border-line p-3">
        <p className="text-sm font-medium">{c.subject}</p><p className="text-xs text-fg-muted">{c.field}</p>
        <div className="mt-2 grid gap-2 lg:grid-cols-2">{c.records.map((r,j)=><div className="border-l-2 border-line-strong p-2" key={j}>
          <p className="text-sm font-medium">{r.value}</p><p className="mt-1 break-words text-xs leading-5 text-fg-muted">{r.quote}</p>
          <p className="mt-2 text-xs text-fg-muted">{safeUrl(r.url)?<a className="break-words text-amber underline" href={safeUrl(r.url)} target="_blank" rel="noopener noreferrer">{r.sourceName}</a>:r.sourceName}</p>
        </div>)}</div>
        <p className="mt-2 text-xs">Review question: do these records describe the same event and time period? Could both accounts be correct?</p>
      </div>)}
    </div>}
    <details className="rounded border border-line p-3">
      <summary className="cursor-pointer text-sm font-medium">Refine selected passages · {selectedRows.length} selected{excluded.length?" · "+excluded.length+" excluded":""}</summary>
      <p className="mt-2 text-xs text-fg-muted">Exclude a passage from the current objective and its working document. This does not delete or modify any saved source. Background records remain separate.</p>
      <div className="mt-2 space-y-2">{selectedRows.map(f=><div className="flex flex-wrap gap-2 border-b border-line pb-2" key={f.evidence.id}>
        <div className="min-w-0 flex-1"><p className="break-words text-xs leading-5">{f.evidence.rawExcerpt}</p><p className="mt-1 text-[11px] text-fg-muted">{f.evidence.sourceName}</p></div>
        <button className={btnGhost+" self-start"} type="button" onClick={()=>onExclude(f.evidence.id)}>Exclude</button>
      </div>)}</div>
      {excluded.length>0 && <div className="mt-3 space-y-2"><button type="button" className={btnGhost} onClick={()=>onRestore()}>Restore all passages</button>{excluded.map(f=><div key={f.evidence.id} className="flex flex-wrap gap-2 border-b border-line pb-2"><p className="min-w-0 flex-1 break-words text-xs text-fg-muted">{f.evidence.rawExcerpt}</p><button type="button" className={btnGhost} onClick={()=>onRestore(f.evidence.id)}>Restore</button></div>)}</div>}
    </details>
    <div className="rounded border border-line p-3">
      <h5 className="text-sm font-medium">Next recommended action</h5>
      {review.thinkingCore && <p className="mt-1 text-xs text-fg-muted">Thinking Core · {review.thinkingCore.phase === "discover" ? "Evidence needed" : "Validate the context"} — {review.thinkingCore.phase === "discover" ? "Obtain attributable professional sources before drawing conclusions." : "Test alternative explanations and avoid assigning personal responsibility from company data."}</p>}
      {recommendation ? <>
        <p className="mt-1 text-xs leading-5 text-fg-muted">{recommendation.reason}</p>
        <button type="button" disabled={recommendation.action==="research"&&researching} className={btnPrimary+" mt-2 justify-center"} onClick={()=>onAction(recommendation.action)}>{ACTION_LABELS[recommendation.action]}<ArrowRight className="size-4"/></button>
        <p className="mt-2 text-[11px] text-fg-muted">{recommendation.mode==="provider"?"Provider access and separate confirmation are required.":recommendation.mode==="review"?"The existing review or conversation controls apply.":"Uses an existing local workspace."}</p>
      </>:<p className="mt-1 text-xs text-fg-muted">No suitable action is currently available.</p>}
      <p className="mt-2 flex gap-1 text-[11px] text-fg-muted"><ShieldCheck className="size-3.5 shrink-0 text-amber"/>Nothing runs automatically. Your selection controls the next action.</p>
    </div>
  </section>;
}

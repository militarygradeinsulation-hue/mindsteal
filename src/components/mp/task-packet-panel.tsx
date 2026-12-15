import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCopy, Download, FileText, ListChecks, ShieldCheck } from "lucide-react";
import { btnGhost, btnPrimary } from "./kit";
import { useStore } from "@/lib/mindprint/store";
import { executeWorkspacePacket, type PacketInput, type PacketOptions } from "@/lib/mindprint/task-packet";
import { intentPassages } from "@/lib/mindprint/intent-workspace";
import { buildReasoningReview } from "@/lib/mindprint/adaptive-reasoning";

type Props = Omit<PacketInput,"notes"|"reminders"|"options"> & { onExecution: () => void };
const defaults: PacketOptions = { business:false, notes:false, reminders:false };

/** The preview is ephemeral; recheck the selected source inputs before export.
 * Do not persist raw objectives, notes, report text or generated documents. */
function revisionKey(input: PacketInput): string {
  const relevant = intentPassages(input.context.findings,input.intent,input.query);
  return JSON.stringify([
    input.mp.id,input.mp.updatedAt,input.mp.subject.name,input.mp.demo,input.intent,input.query,input.options,
    input.context.background,input.context.readiness,input.context.sourceCount,input.context.findings.length,
    buildReasoningReview(input.context,input.intent,input.query,input.options.business?input.linkedReports.length:0),
    relevant.rows.map(f=>[f.evidence.id,f.evidence.sourceId,f.evidence.rawExcerpt,f.evidence.sourceName,f.evidence.observationType,f.safeUrl]),
    input.options.business ? input.linkedReports.slice(0,6).map(({report})=>[report.id,report.version,report.deletedAt,report.title,report.fileName,report.executiveSummary,report.findings?.slice(0,3),report.matchedMindprintIds]) : [],
    input.options.notes ? input.notes.filter(n=>n.mindprintId===input.mp.id).slice(-6) : [],
    input.options.reminders ? input.reminders.filter(n=>n.mindprintId===input.mp.id).slice(-6) : [],
  ]);
}

export function TaskPacketPanel({ mp, context, intent, query, linkedReports, onExecution }: Props) {
  const allNotes = useStore(s=>s.notes);
  const allReminders = useStore(s=>s.reminders);
  const notes = useMemo(()=>(allNotes ?? []).filter(n=>n.mindprintId===mp.id),[allNotes,mp.id]);
  const reminders = useMemo(()=>(allReminders ?? []).filter(n=>n.mindprintId===mp.id),[allReminders,mp.id]);
  const [options,setOptions] = useState<PacketOptions>(defaults);
  const [execution,setExecution] = useState<{key:string; result:ReturnType<typeof executeWorkspacePacket>} | null>(null);
  const [reviewed,setReviewed] = useState(false);
  const [status,setStatus] = useState("");
  const input: PacketInput = { mp,context,intent,query,linkedReports,notes,reminders,options };
  const key = revisionKey(input);
  const stale = execution !== null && execution.key !== key;
  const packet = !stale && execution?.result.ok ? execution.result.state.packet : null;
  const canExport = !!packet && reviewed;
  const updateOption = (kind:keyof PacketOptions,value:boolean) => {
    setOptions(o=>({...o,[kind]:value})); setReviewed(false); setStatus("");
  };
  function build() {
    const result = executeWorkspacePacket(input);
    setExecution({key,result}); setReviewed(false);
    setStatus(result.ok ? "Task document assembled locally. Review it before export." : "Execution stopped. Inspect the step results and try again.");
    onExecution();
  }
  async function copy() {
    if (!packet || !canExport) return;
    try { await navigator.clipboard.writeText(packet.text); setStatus("Document copied to your clipboard."); }
    catch { setStatus("Clipboard is unavailable. Use Download instead."); }
  }
  function download() {
    if (!packet || !canExport) return;
    const blob = new Blob([packet.text],{type:"text/plain;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href=url; link.download="aetheris-"+intent+"-brief.txt";
    document.body.appendChild(link); link.click(); link.remove();
    // Release the local object URL after the browser has initiated the download.
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    setStatus("Download requested. Your browser controls the final save.");
  }
  return <section className="space-y-3 rounded border border-line-strong bg-panel p-4" aria-label="Context and execution engine" data-testid="aetheris-task-execution">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><p className="eyebrow text-amber">Context engine · Local execution</p><h4 className="mt-1 flex items-center gap-2 text-base font-medium"><ListChecks className="size-4 text-amber" /> Build a working document</h4>
      <p className="mt-1 text-xs leading-5 text-fg-muted">Collect the relevant saved records, separate their provenance, review gaps and assemble a task-specific document. No new AI or research request.</p></div>
      <span className="rounded border border-line px-2 py-1 text-[10px] text-fg-muted">LOCAL · NO PROVIDER CALL</span>
    </div>
    <fieldset className="rounded border border-line p-3">
      <legend className="px-1 text-xs font-medium">Context to include</legend>
      <p className="text-xs text-fg-muted">Selected profile only. Professional evidence and documented background are included when available.</p>
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div className="border border-line p-2"><span className="block font-medium">Professional evidence</span><span className="text-xs text-fg-muted">{context.findings.length} available passages · bounded selection</span></div>
        <div className="border border-line p-2"><span className="block font-medium">Documented background</span><span className="text-xs text-fg-muted">{context.background.length} available entries</span></div>
        {([
          ["business","Linked Golden Reports",linkedReports.length],
          ["notes","My notes (may be private)",notes.length],
          ["reminders","My reminders",reminders.length],
        ] as const).map(([kind,label,count])=><label className="flex cursor-pointer items-start gap-2 border border-line p-2" key={kind}>
          <input type="checkbox" className="mt-1 accent-amber" checked={options[kind]} disabled={count===0} onChange={e=>updateOption(kind,e.target.checked)} />
          <span><span className="block font-medium">{label}</span><span className="text-xs text-fg-muted">{count} linked or saved records · optional</span></span>
        </label>)}
      </div>
    </fieldset>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={btnPrimary} onClick={build}><FileText className="size-4" />{execution ? "Rebuild document" : "Execute document plan"}</button>
      {execution && <button type="button" className={btnGhost} onClick={()=>{setExecution(null);setReviewed(false);setStatus("Draft discarded. Original records are unchanged.");}}>Discard draft</button>}
    </div>
    {stale && <p className="rounded border border-amber/40 p-2 text-xs text-amber" role="status">The objective or selected records changed. Rebuild before you review or export.</p>}
    {execution && <div className="rounded border border-line p-3">
      <h5 className="text-sm font-medium">Execution trace</h5>
      <ol className="mt-2 space-y-2">{execution.result.receipts.map(step=><li key={step.id} className="flex gap-2 border-b border-line pb-2 last:border-b-0 last:pb-0">
        <span className={"mt-0.5 shrink-0 font-mono text-[10px] uppercase "+(step.status==="complete"?"text-amber":"text-fg-muted")}>{step.status}</span>
        <div className="min-w-0 flex-1"><p className="text-sm font-medium">{step.label}</p><p className="text-xs leading-5 text-fg-muted">{step.detail}</p></div>
        <span className="shrink-0 text-[10px] text-fg-muted">{step.elapsedMs} ms</span>
      </li>)}</ol>
      <div className="mt-2 flex items-center gap-2 text-xs text-fg-muted"><ShieldCheck className="size-4 text-amber" />{reviewed && packet ? "Review acknowledged by you" : "Human review required for export"}</div>
    </div>}
    {packet && <div className="space-y-3 rounded border border-line p-3">
      <h5 className="text-sm font-medium">{packet.title}</h5>
      <p className="text-xs text-fg-muted">{packet.records.length} selected records · private working document</p>
      <pre tabIndex={0} aria-label="Task document preview" className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words border border-line bg-panel-2 p-3 font-sans text-sm leading-6">{packet.text}</pre>
      <label className="flex items-start gap-2 text-xs leading-5 text-fg-muted">
        <input type="checkbox" className="mt-1 accent-amber" checked={reviewed} onChange={e=>setReviewed(e.target.checked)} />
        I reviewed the source attribution, relevance and any private or user-provided context. I understand this is a working document, not an independently verified assessment.
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} disabled={!canExport} onClick={()=>void copy()}><ClipboardCopy className="size-4" />Copy reviewed document</button>
        <button type="button" className={btnPrimary} disabled={!canExport} onClick={download}><Download className="size-4" />Download TXT</button>
      </div>
      {reviewed && <p className="flex items-center gap-1 text-xs text-amber"><CheckCircle2 className="size-3.5" />Review acknowledged. You still decide whether the overall task was useful.</p>}
    </div>}
    {status && <p className="text-xs text-fg-muted" aria-live="polite">{status}</p>}
    <p className="text-[11px] leading-5 text-fg-muted">This engine creates a local draft only. It does not edit source records, send messages, publish reports, run scans or transfer data to other applications. Discarding the draft does not undo an exported file or clipboard copy.</p>
  </section>;
}

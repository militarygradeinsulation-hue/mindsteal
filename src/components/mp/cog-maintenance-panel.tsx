import { useEffect, useMemo, useRef, useState } from "react";
import type { Mindprint, EvidenceRecord } from "@/lib/mindprint/types";
import { cogReport, cogRuns, cogReviewed, cogDue, type CogIssue, type CogPattern } from "@/lib/mindprint/cog-maintenance";
import { acknowledgeCog, runCogNow } from "@/lib/mindprint/cog-maintenance-client";
import { useStore, useCloudSyncStatus, getSyncedVaultOwner } from "@/lib/mindprint/store";
import "./cog-maintenance-panel.css";

const pretty = (s: string) => s.replace(/\./g, " / ").replace(/[-_]/g, " ");
const when = (s: string) => { const n = Date.parse(s); return Number.isFinite(n) ? new Date(n).toLocaleString() : "Unknown"; };
function SourceLink({ url }: { url?: string }) {
  return url && /^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer">Open source ↗</a> : null;
}
function Quote({ record }: { record: EvidenceRecord }) {
  return <blockquote><p>{record.rawExcerpt}</p><small>{record.sourceName} · capture {record.date || "date unknown"}</small><SourceLink url={record.sourceUrl}/></blockquote>;
}
export function CogMaintenancePanel({ mp }: { mp: Mindprint }) {
  const live = useStore(s => s.mindprints.find(p => p.id === mp.id)) ?? mp;
  const audit = useStore(s => s.audit);
  const cloud = useCloudSyncStatus();
  const now = new Date().toISOString().slice(0, 10) + "T00:00:00Z";
  const report = useMemo(() => cogReport(live, now), [live, now]);
  const history = useMemo(() => cogRuns(audit, live.id), [audit, live.id]);
  const reviews = useMemo(() => cogReviewed(audit, live.id), [audit, live.id]);
  const [filter, setFilter] = useState<"open" | "all" | "reviewed">("open");
  const [selected, select] = useState<{type:"issue" | "pattern"; id:string} | null>(null);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const ready = !mp.demo && cloud.phase === "saved" && !!getSyncedVaultOwner();
  const latest = history[0];
  const recent = history.slice(0, 8);
  const m = report.metrics;
  const open = report.issues.filter(i => !reviews.get(i.id)).length;
  const reviewed = report.issues.length - open;
  const issues = report.issues.filter(i => filter === "all" || (filter === "reviewed") === Boolean(reviews.get(i.id)));
  const detail = selected?.type === "issue" ? report.issues.find(i => i.id === selected.id) : undefined;
  const pattern = selected?.type === "pattern" ? report.patterns.find(p => p.signal === selected.id) : undefined;
  const percentage = m.saved ? Math.round(100 * m.verified / m.saved) : 0;
  const nextDue = cogDue(live, audit, new Date().toISOString());
  function run() {
    if (!ready || running) return;
    setRunning(true); setNotice("Checking saved source citations and recovering eligible excerpts…");
    timer.current = setTimeout(() => {
      try { setNotice(runCogNow(live.id) ? "Maintenance pass complete. The audit is queued for cloud save." : "Unable to save a new pass; check the vault connection or storage limit."); }
      catch { setNotice("Check could not finish. No source was changed."); }
      finally { setRunning(false); timer.current = null; }
    }, 50);
  }
  function mark(issue: CogIssue) {
    if (!ready) return;
    try { if (acknowledgeCog(live.id, issue.id, !reviews.get(issue.id))) setNotice("Review status updated. Original evidence unchanged."); }
    catch { setNotice("Review could not be recorded. Try again after cloud sync."); }
  }
  const stages = [
    { label:"CAPTURE", n:m.sources, desc:"saved sources", color:"cyan" },
    { label:"VERIFY", n:m.verified, desc:"traceable excerpts", color:"cyan" },
    { label:"RECOVER", n:latest?.cog.added ?? 0, desc:"last pass additions", color:"cyan" },
    { label:"CONSOLIDATE", n:m.patterns, desc:"recurring topics", color:"cyan" },
    { label:"REVIEW", n:open, desc:"open checks", color:"amber" },
  ];
  function PatternDetail({ item }: {item:CogPattern}) {
    return <><small>RECURRING SOURCE TOPIC · NOT A TRAIT</small><h4>{pretty(item.signal)}</h4><p>{item.documents} distinct source documents contain this signal. These are textual matches, not proof that the person thinks in a specific way.</p>{item.excerpts.map(e => <Quote key={e.id} record={e}/>)}</>;
  }
  return <section className="mp-cog" aria-label="COG live maintenance dashboard">
    <header className="mp-cog-title"><div><small>COG / KNOWLEDGE MAINTENANCE</small><h3>Maintenance console</h3></div><div className="mp-cog-status"><i className={ready ? "on" : ""}/>{mp.demo ? "DEMO · READ ONLY" : ready ? "AUTO CHECKS READY" : "WAITING FOR VAULT SYNC"}</div></header>
    <div className="mp-cog-topline"><span>{live.subject.name}</span><span>LAST RUN · {latest ? when(latest.at) : "Not yet checked"}</span><button type="button" onClick={run} disabled={!ready || running}>{running ? "Checking…" : "Run now"}</button></div>
    <p className="mp-cog-notice" role="status">{notice || (nextDue ? "A maintenance pass is due; the open app checks synchronized profiles in batches." : "Up to date with saved evidence. Routine recheck every seven days while the app is open.")}</p>
    <div className="mp-cog-pipeline" key={latest?.id ?? "pending"} data-running={running}>
      {stages.map((s, i) => <div key={s.label} className={"mp-cog-stage " + s.color}><small>{s.label}</small><strong>{s.n}</strong><span>{s.desc}</span>{i < stages.length - 1 && <b aria-hidden="true" className="mp-cog-wire"><i/></b>}</div>)}
    </div>
    <div className="mp-cog-meters">
      <article><small>QUOTE TRACEABILITY</small><strong>{m.saved ? percentage + "%" : "—"}</strong><div className="mp-cog-gauge" aria-label={m.verified + " of " + m.saved + " saved excerpts traceable"}><i style={{width:percentage + "%"}}/></div><span>{m.verified} / {m.saved} saved excerpts</span></article>
      <article><small>IDENTITY BINDING</small><strong>{m.bound} / {m.sources}</strong><div className="mp-cog-gauge"><i style={{width:(m.sources ? 100*m.bound/m.sources : 0) + "%"}}/></div><span>Eligible saved sources</span></article>
      <article><small>RECOVERY QUEUE</small><strong>{m.recoverable}</strong><span>Eligible unsaved excerpts</span><span>Up to 40 saved per pass</span></article>
      <article><small>REVIEW ITEMS</small><strong className="amber">{open}</strong><div className="mp-cog-gauge warning"><i style={{width:(m.issues ? 100*reviewed/m.issues : 0) + "%"}}/></div><span>{reviewed} acknowledged · {m.stale} older captures</span></article>
      <article><small>KNOWLEDGE PATTERNS</small><strong>{m.patterns}</strong><span>Three or more distinct documents</span></article>
      <article><small>LOGGED OUTCOMES</small><strong>{m.outcomes}</strong><span>Owner-confirmed or refuted predictions</span></article>
    </div>
    <div className="mp-cog-grid">
      <div className="mp-cog-list">
        <div className="mp-cog-section"><h4>Review queue · {issues.length}</h4><div role="group" aria-label="Filter review items">{(["open","all","reviewed"] as const).map(k => <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{k}</button>)}</div></div>
        <div className="mp-cog-scroll">{issues.length ? issues.map(issue => <button type="button" key={issue.id} className="mp-cog-row" aria-pressed={selected?.id === issue.id} onClick={() => select({type:"issue",id:issue.id})}><i className={reviews.get(issue.id) ? "reviewed" : "warning"}/><div><small>{pretty(issue.kind)} · {reviews.get(issue.id) ? "REVIEWED" : "OPEN"}</small><strong>{issue.title}</strong><span>{issue.source?.name ?? issue.evidence?.sourceName ?? "Saved analysis"}</span></div><b>›</b></button>) : <p>{filter === "open" ? "No open review items." : "No matching review items."}</p>}</div>
        <div className="mp-cog-section"><h4>Consolidated topics · {m.patterns}</h4></div>
        <div className="mp-cog-scroll mp-cog-patterns">{report.patterns.length ? report.patterns.map(p => <button type="button" key={p.signal} className="mp-cog-row" aria-pressed={selected?.id === p.signal} onClick={() => select({type:"pattern",id:p.signal})}><i/><div><strong>{pretty(p.signal)}</strong><span>{p.documents} source documents</span></div><b>{p.documents}</b></button>) : <p>At least three distinct source documents are needed for a recurring topic.</p>}</div>
      </div>
      <article className="mp-cog-inspector"><div className="mp-cog-section"><h4>Evidence inspector</h4></div>
        {detail ? <><small>{pretty(detail.kind)} · {reviews.get(detail.id) ? "ACKNOWLEDGED" : "UNRESOLVED"}</small><h4>{detail.title}</h4><p>{detail.detail}</p>
          {detail.evidence && <Quote record={detail.evidence}/>}
          {detail.source && <section><small>SAVED CAPTURE · {detail.source.name}</small><p className="mp-cog-capture">{detail.source.text.slice(0, 1200)}{detail.source.text.length > 1200 ? "…" : ""}</p><SourceLink url={detail.source.url}/></section>}
          {detail.cites?.map((c,i) => <blockquote key={i}><p>{c.text}</p><SourceLink url={c.sourceUrl}/></blockquote>)}
          <button type="button" disabled={!ready} onClick={() => mark(detail)}>{reviews.get(detail.id) ? "Reopen review" : "Acknowledge review"}</button>
          <small>Acknowledging a check does not certify a claim, change evidence, or remove history.</small></>
          : pattern ? <PatternDetail item={pattern}/> : <p>Select a check or consolidated topic to inspect the actual source material and review status. The brain camera does not move.</p>}
      </article>
    </div>
    <div className="mp-cog-history"><div className="mp-cog-section"><h4>Run log · {history.length} retained</h4><span>AUDIT · LATEST 300 VAULT EVENTS</span></div>
      {recent.length ? <div className="mp-cog-runs">{recent.map(e => <div key={e.id}><time>{when(e.at)}</time><span>{e.cog.trigger.toUpperCase()}</span><div className="mp-cog-run-bar"><i style={{width:(e.cog.metrics.saved ? 100*e.cog.metrics.verified/e.cog.metrics.saved : 0) + "%"}}/></div><strong>{e.cog.metrics.verified} verified</strong><span>+{e.cog.added}</span><span>{e.cog.metrics.issues} checks</span></div>)}</div> : <p>No recorded maintenance runs for this profile yet.</p>}
    </div>
    <footer>Local source verification only · no live web revalidation, automatic deletion, private-trait inference or external memory transfer. Original records are retained. Automatic checks require an open, synchronized app.</footer>
  </section>;
}

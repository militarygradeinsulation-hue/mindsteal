import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Compass, Search } from "lucide-react";
import { Panel, btnGhost, btnPrimary, inputCls } from "./kit";
import { TaskPacketPanel } from "./task-packet-panel";
import { ReasoningReviewPanel } from "./reasoning-review-panel";
import { applyEvidenceReview, buildReasoningReview } from "@/lib/mindprint/adaptive-reasoning";
import { WORKSPACE_INTENTS, ACTION_LABELS, resolveWorkspaceIntent, workspaceContext, intentPassages,
  type WorkspaceIntent, type WorkspaceAction } from "@/lib/mindprint/intent-workspace";
import { emptyTaskSession, emptyMetrics, transitionTask, outcomeSummary, type TaskEvent, type TaskSession } from "@/lib/aetheris/intent-engine";
import type { CompanyGoldenReport, Mindprint } from "@/lib/mindprint/types";

type Props = {
  mp: Mindprint;
  linkedReports: { report: CompanyGoldenReport; workspaceName?: string }[];
  researching: boolean;
  onAction: (action: WorkspaceAction, draft?: string) => boolean;
};
const validIntent = (x: unknown): x is WorkspaceIntent => WORKSPACE_INTENTS.some(d => d.id === x);
type SavedSession = { session: TaskSession; intent: WorkspaceIntent | null };
const storageKey = (id: string) => "aetheris:intent-workspace:v1:" + id;
function readSession(id: string): SavedSession {
  const fallback: SavedSession = { session: emptyTaskSession(), intent: null };
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(id)) || "null");
    if (!saved || typeof saved !== "object" || !saved.session?.metrics) return fallback;
    const metrics = emptyMetrics();
    for (const k of Object.keys(metrics) as (keyof typeof metrics)[]) {
      const n = saved.session.metrics[k];
      if (typeof n === "number" && Number.isFinite(n) && n >= 0) metrics[k] = Math.min(n, Number.MAX_SAFE_INTEGER);
    }
    const raw = saved.session.active;
    const active = raw && Number.isSafeInteger(raw.revisions) && raw.revisions >= 0
      && (raw.correctionAt === null || Number.isFinite(raw.correctionAt))
      ? { revisions: raw.revisions as number, correctionAt: raw.correctionAt as number | null } : null;
    return { session: { metrics, active }, intent: validIntent(saved.intent) ? saved.intent : null };
  } catch { return fallback; }
}

export function IntentWorkspace({ mp, linkedReports, researching, onAction }: Props) {
  const [objective, setObjective] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [selected, setSelected] = useState<WorkspaceIntent | null>(null);
  const [suggestions, setSuggestions] = useState<WorkspaceIntent[]>([]);
  const [restricted, setRestricted] = useState(false);
  const [session, setSession] = useState(emptyTaskSession);
  const sessionRef = useRef(session);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [refinedTopic, setRefinedTopic] = useState<string | null>(null);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const baseContext = useMemo(() => workspaceContext(mp), [mp]);
  const excluded = useMemo(() => baseContext.findings.filter(f=>excludedIds.includes(f.evidence.id)), [baseContext,excludedIds]);
  const context = useMemo(() => applyEvidenceReview(baseContext, excludedIds), [baseContext,excludedIds]);
  const topic = refinedTopic ?? submitted;
  const definition = WORKSPACE_INTENTS.find(x => x.id === selected);
  const passages = useMemo(() => selected ? intentPassages(context.findings, selected, topic) : null, [context.findings, selected, topic]);
  const review = useMemo(() => selected ? buildReasoningReview(context,selected,topic,linkedReports.length,excluded.length) : null,[context,selected,topic,linkedReports.length,excluded.length]);
  const metrics = outcomeSummary(session.metrics);
  const dispatch = (event: TaskEvent) => {
    const next = transitionTask(sessionRef.current, event);
    sessionRef.current = next;
    setSession(next);
    // Persist before a route action can unmount this component.
    try { sessionStorage.setItem(storageKey(mp.id), JSON.stringify({ session: next, intent: selected })); } catch { /* optional */ }
  };
  useEffect(() => {
    const saved = readSession(mp.id);
    sessionRef.current = saved.session; setSession(saved.session); setSelected(saved.intent); setLoaded(true);
  }, [mp.id]);
  useEffect(() => {
    if (!loaded) return;
    // Store only numeric task feedback and the selected intent enum, never
    // the objective, source text, chat messages or report content.
    try { sessionStorage.setItem(storageKey(mp.id), JSON.stringify({ session, intent: selected })); }
    catch { /* Browser storage is optional; the current task remains usable. */ }
  }, [loaded, mp.id, session, selected]);

  function select(intent: WorkspaceIntent) {
    if (!session.active) dispatch({ type: "start" });
    else if (selected && selected !== intent) dispatch({ type: "revise" });
    if (restricted) { setSubmitted(""); setObjective(""); }
    if (selected !== intent) { setRefinedTopic(null); setExcludedIds([]); }
    setSelected(intent); setRestricted(false); setSuggestions([]); setNotice("");
  }
  function submit() {
    const text = objective.trim();
    if (!text || !loaded) return;
    const result = resolveWorkspaceIntent(text);
    if (!session.active) dispatch({ type: "start" });
    else if (text !== submitted) dispatch({ type: "revise" });
    setSubmitted(text); setNotice(""); setRefinedTopic(null); setExcludedIds([]);
    if (result.kind === "restricted") {
      setSubmitted(""); setSelected(null); setSuggestions([]); setRestricted(true); return;
    }
    setRestricted(false);
    if (result.kind === "matched") { setSelected(result.intent); setSuggestions(result.alternatives); }
    else { setSelected(null); setSuggestions(result.alternatives); }
  }
  function reset() {
    if (session.active) dispatch({ type: "abandon" });
    setSelected(null); setObjective(""); setSubmitted(""); setSuggestions([]); setRestricted(false); setNotice(""); setRefinedTopic(null); setExcludedIds([]);
  }
  function reviseEvidence(nextTopic?: string) {
    if (nextTopic !== undefined && resolveWorkspaceIntent(nextTopic).kind === "restricted") { setNotice("Use a documented professional topic rather than a private trait or consequential decision."); return; }
    if (!sessionRef.current.active) dispatch({type:"start"});
    dispatch({type:"revise"});
    if (nextTopic !== undefined) setRefinedTopic(nextTopic);
    setNotice("Context refined for this objective. Saved records are unchanged.");
  }
  function run(action: WorkspaceAction) {
    if (!definition || (!definition.actions.includes(action) && review?.recommendation?.action !== action)) return;
    const draft = action === "chat" ? (selected === "conversation" && /^(what|how|why|when|where|would|could|can|do|did|tell)\b/i.test(submitted)
      ? submitted : review?.questions[0] ?? definition.questions[0]) : undefined;
    // Navigation and research are explicit, user-initiated actions. Opening
    // the planner never invokes a model, creates a report or starts a scan.
    if (onAction(action, draft)) {
      if (!session.active) dispatch({ type: "start" });
      dispatch({ type: "action" });
      setNotice(action === "research" ? "Research requested. Review the saved results when it finishes." : action === "chat" ? "Conversation opened. Review and send the suggested question when ready." : "Action opened. Confirm below when the result meets your objective.");
    }
  }

  return <Panel id="aetheris-intent-workspace" className="no-print mb-5" eyebrow="Aetheris adaptive intelligence · Saved evidence" title={<span className="flex items-center gap-2"><Compass className="size-4 text-amber" /> What do you want to accomplish?</span>}>
    <p className="text-sm leading-6 text-fg-muted">Describe your outcome or select a starting point. Mindprint arranges the relevant evidence, questions and existing tools. No new search or AI request starts automatically.</p>
    {mp.demo && <p className="mt-2 text-xs text-amber">Demo profile · synthetic records only.</p>}
    <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={e => { e.preventDefault(); submit(); }}>
      <label className="sr-only" htmlFor={"objective-" + mp.id}>Describe your objective</label>
      <input id={"objective-" + mp.id} className={inputCls + " min-w-0 flex-1"} value={objective} maxLength={500} onChange={e => setObjective(e.target.value)} placeholder="e.g. Prepare for a meeting about project delivery" />
      <button type="submit" className={btnPrimary + " justify-center"} disabled={!loaded || !objective.trim()}><Search className="size-4" /> Build workspace</button>
    </form>
    {restricted && <p className="mt-3 rounded border border-amber/40 p-3 text-sm" role="status">This workspace supports documented professional information and discussion preparation. It does not infer private traits or make employment decisions about people. Choose a professional objective below.</p>}
    <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3" role="group" aria-label="Choose an objective">
      {WORKSPACE_INTENTS.map(item => <button key={item.id} type="button" disabled={!loaded} aria-pressed={selected === item.id}
        onClick={() => select(item.id)}
        className={"min-w-0 rounded border p-3 text-left hover:border-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber " + (selected === item.id ? "border-amber bg-amber/10" : suggestions.includes(item.id) ? "border-amber/50 bg-panel-2" : "border-line")}>
        <span className="block text-sm font-medium">{item.label}{suggestions.includes(item.id) && <span className="ml-2 text-[10px] font-normal text-amber">Suggested</span>}</span>
        <span className="mt-1 block text-xs leading-5 text-fg-muted">{item.description}</span>
      </button>)}
    </div>
    {!definition && suggestions.length > 0 && <p className="mt-3 text-sm text-fg-muted" role="status">Several directions may fit. Select the highlighted option that best matches your outcome, or choose another.</p>}
    {definition && <section className="mt-5 space-y-4 border-t border-line pt-4" aria-label="Adaptive task workspace" data-testid="adaptive-task-workspace">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><p className="eyebrow text-amber">Selected objective</p><h3 className="mt-1 text-lg font-semibold">{definition.label}</h3><p className="text-xs text-fg-muted">{definition.description}</p></div>
        <button type="button" className={btnGhost} onClick={reset}>New objective</button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Evidence coverage">
        {[[context.findings.length, "Source-traceable passages"], [context.sourceCount, "Cited source records"], [context.readiness.sourceDomains, "Publisher domains"], [context.background.length, "Documented background entries"]].map(([n, label]) => <div key={label} className="rounded border border-line p-3"><p className="font-mono text-xl text-amber">{n}</p><p className="text-xs text-fg-muted">{label}</p></div>)}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {["meeting", "background", "report"].includes(definition.id) && context.background.length > 0 && <section className="rounded border border-line p-3">
          <h4 className="text-sm font-medium">Documented background</h4>
          <ul className="mt-2 space-y-2">{context.background.slice(0, 6).map((row, i) => <li key={i} className="border-l border-line-strong pl-3 text-sm"><span className="block text-xs text-fg-muted">{row.label}</span>{row.detail}{row.url && <a href={row.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs text-amber underline">Source</a>}</li>)}</ul>
        </section>}
        {["evidence", "research", "report", "meeting"].includes(definition.id) && <section className="rounded border border-line p-3">
          <h4 className="text-sm font-medium">Source coverage · {context.readiness.label}</h4>
          <p className="mt-1 text-xs text-fg-muted">Coverage measures the saved material, not the accuracy of a person's personality or future behavior.</p>
          {context.readiness.issues.length ? <ul className="mt-2 space-y-1 text-sm text-fg-muted">{context.readiness.issues.slice(0, 4).map(issue => <li key={issue}>{issue}</li>)}</ul> : <p className="mt-2 text-sm">Current coverage meets the configured report readiness thresholds.</p>}
          {definition.id === "research" && <ul className="mt-3 space-y-1 text-xs text-fg-muted">{context.readiness.nextSteps.slice(0, 3).map(step => <li key={step}>{step}</li>)}</ul>}
        </section>}
        <section className="rounded border border-line p-3">
          <h4 className="text-sm font-medium">{passages?.matchedTopic ? "Topic-keyword matched saved passages" : "Selected saved passages"}</h4>
          {topic && !passages?.matchedTopic && <p className="mt-1 text-xs text-fg-muted">General selection: no specific matching keyword was found. These records do not establish that the requested topic was addressed.</p>}
          {passages?.rows.length ? <div className="mt-3 space-y-3">{passages.rows.map(({ evidence, safeUrl }) => <blockquote key={evidence.id} className="border-l-2 border-line-strong pl-3">
            <p className="break-words text-sm leading-6">{evidence.rawExcerpt}</p>
            <cite className="mt-1 block text-xs not-italic text-fg-muted">{safeUrl ? <a className="text-amber underline" href={safeUrl} target="_blank" rel="noopener noreferrer">{evidence.sourceName}</a> : evidence.sourceName} · {evidence.observationType === "user_provided" ? "User-provided record" : "Saved source"}</cite>
          </blockquote>)}</div> : <p className="mt-2 text-sm text-fg-muted">No source-traceable passage is available yet. Review or add sources before drawing conclusions.</p>}
        </section>
        <section className="rounded border border-line p-3"><h4 className="text-sm font-medium">Questions to explore</h4><ul className="mt-2 space-y-2">{(review?.questions ?? definition.questions).map(q => <li className="border-l border-line-strong pl-3 text-sm" key={q}>{q}</li>)}</ul><p className="mt-3 text-xs text-fg-muted">These are suggested discussion questions, not claims about the person.</p></section>
        {["meeting", "business"].includes(definition.id) && <section className="rounded border border-line p-3">
          <h4 className="text-sm font-medium">Linked business context</h4>
          <p className="mt-1 text-xs text-fg-muted">Linked Golden Reports are separate business context, not proof of an individual's actions or responsibility.</p>
          {linkedReports.length ? <ul className="mt-2 space-y-3">{linkedReports.slice(0, 3).map(({ report }) => <li key={report.id} className="border-l border-line-strong pl-3"><span className="block text-sm font-medium">{report.title || report.fileName}</span>{report.executiveSummary && <p className="mt-1 text-xs text-fg-muted">{report.executiveSummary.slice(0, 300)}</p>}<p className="text-xs text-fg-muted">{report.findings?.length ?? 0} recorded business findings</p></li>)}</ul> : <p className="mt-2 text-sm text-fg-muted">No linked business report.</p>}
        </section>}
      </div>
      {review && <ReasoningReviewPanel key={definition.id+":"+submitted} review={review} topic={topic} selectedRows={passages?.rows ?? []} excluded={excluded} researching={researching}
        onRefine={value=>reviseEvidence(value)} onExclude={id=>{setExcludedIds(ids=>ids.includes(id)?ids:[...ids,id]);reviseEvidence();}}
        onRestore={id=>{setExcludedIds(ids=>id?ids.filter(x=>x!==id):[]);reviseEvidence();}} onAction={run} />}
      <TaskPacketPanel key={definition.id} mp={mp} context={context} intent={definition.id} query={topic} linkedReports={linkedReports}
        onExecution={() => { if (!sessionRef.current.active) dispatch({ type: "start" }); dispatch({ type: "action" }); }} />
      <div className="rounded border border-line p-3">
        <h4 className="text-sm font-medium">Choose the next action</h4>
        <div className="mt-2 flex flex-wrap gap-2">{definition.actions.map((action, i) => <button key={action} type="button" disabled={action === "research" && researching} className={(i === 0 ? btnPrimary : btnGhost) + " justify-center"} onClick={() => run(action)}>{action === "research" && researching ? "Researching…" : ACTION_LABELS[action]}<ArrowRight className="size-3.5" /></button>)}</div>
        <p className="mt-2 text-xs text-fg-muted">Actions use existing tools and permissions. A new public scan or a sent AI chat message may use your configured provider allowance.</p>
      </div>
      {notice && <p className="text-sm text-fg-muted" aria-live="polite">{notice}</p>}
      {session.active ? <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3" aria-label="Verify task outcome">
        <span className="mr-1 text-xs text-fg-muted">Did this meet your objective?</span>
        <button type="button" className={btnPrimary} onClick={() => { dispatch({ type: "verify", now: Date.now() }); setNotice("Outcome confirmed by you."); }}><CheckCircle2 className="size-4" /> Yes, useful</button>
        <button type="button" className={btnGhost} onClick={() => { dispatch({ type: "correction", now: Date.now() }); setNotice("Refine your objective or choose a different direction. Confirm when the correction is useful."); }}>Needs correction</button>
      </div> : <p className="text-xs text-fg-muted">Start a new objective or select another action to continue.</p>}
    </section>}
    {!definition && session.active && <button className={btnGhost + " mt-3"} type="button" onClick={reset}>Clear objective</button>}
    <details className="mt-4 rounded border border-line p-3">
      <summary className="cursor-pointer text-xs font-medium text-fg-muted">Task quality · this browser tab</summary>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
        <div><p className="font-mono text-lg">{session.metrics.started}</p>Tasks started</div>
        <div><p className="font-mono text-lg">{session.metrics.verified}</p>User-confirmed useful</div>
        <div><p className="font-mono text-lg">{metrics.firstPassRate === null ? "—" : metrics.firstPassRate + "%"}</p>First-pass among confirmed</div>
        <div><p className="font-mono text-lg">{metrics.promptChurn ?? "—"}</p>Objective revisions per task</div>
        <div><p className="font-mono text-lg">{metrics.correctionSeconds === null ? "—" : metrics.correctionSeconds + "s"}</p>Mean resolved correction time</div>
        <div><p className="font-mono text-lg">{session.metrics.actionRequests}</p>Actions requested</div>
        <div><p className="font-mono text-lg">{session.metrics.abandoned}</p>Explicitly abandoned</div>
      </div>
      <p className="mt-3 text-xs leading-5 text-fg-muted">These are measured interactions and your feedback, not inferred success scores. Only numeric counters and the active objective category stay in this tab; no raw objectives or answers are saved by this planner. Provider cost and cross-application metrics are not measured yet.</p>
    </details>
  </Panel>;
}

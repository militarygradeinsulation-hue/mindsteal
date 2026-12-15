import { useMemo, useState } from "react";
import { CheckCircle2, FileSearch, GitCompare, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { buildDecisionLab, normalizeDecisionCases, type ProfessionalDecisionCase } from "@/lib/mindprint/decision-evidence-lab";
import { setState, uid, audit } from "@/lib/mindprint/store";
import { Panel, inputCls } from "./kit";

const tabs = ["Hypothesis stress test", "Decision ledger", "Source independence", "Missing evidence"] as const;
type Tab = typeof tabs[number];
const empty = {
  title: "", date: "", situation: "", alternatives: "", constraints: "", reason: "",
  decision: "", outcome: "", evidenceUrl: "",
};
type CaseFields = typeof empty;
const fields: { key: keyof CaseFields; label: string; placeholder: string; rows?: number }[] = [
  { key: "title", label: "Decision title", placeholder: "Project launch, vendor choice, difficult team decision" },
  { key: "date", label: "Decision date (YYYY-MM-DD)", placeholder: "2026-10-01" },
  { key: "situation", label: "Situation and stakes", placeholder: "What was happening? Describe the professional context", rows: 2 },
  { key: "alternatives", label: "Viable alternatives", placeholder: "Which options were realistically considered?", rows: 2 },
  { key: "constraints", label: "Constraints and role obligations", placeholder: "Budget, policy, deadline, authority, team or customer requirements", rows: 2 },
  { key: "reason", label: "Reason given at the time", placeholder: "What explanation was documented before the outcome became known?", rows: 2 },
  { key: "decision", label: "Actual decision", placeholder: "What did the person or team choose?", rows: 2 },
  { key: "outcome", label: "Observed outcome (optional)", placeholder: "What happened afterward? Leave empty when unknown", rows: 2 },
  { key: "evidenceUrl", label: "Supporting source URL (optional)", placeholder: "https://example.org/announcement" },
];

/** Descriptive reconstruction of facts entered into the private casebook.
 * Arrows express documented sequence, not proven causation.
 */
function DecisionTrace({ record }: { record: ProfessionalDecisionCase }) {
  const stages = [
    ["Situation", record.situation],
    ["Alternatives", record.alternatives],
    ["Constraints", record.constraints],
    ["Rationale", record.reason],
    ["Decision", record.decision],
    ["Outcome", record.outcome],
  ];
  return <details className="mt-3 rounded border border-line p-3">
    <summary className="cursor-pointer text-xs font-medium text-amber">Reconstruct the documented decision chain</summary>
    <p className="mt-2 text-[11px] leading-5 text-fg-muted">Sequence of owner-entered information, not proof that any factor caused the choice. Missing steps remain explicit.</p>
    <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {stages.map(([label, value], index) =>
        <div key={label} className="min-w-0 rounded border border-line bg-panel p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase text-amber">{index + 1}. {label}</span>
            <span className={"font-mono text-[9px] " + (value ? "text-fg-muted" : "text-amber")}>{value ? "Recorded" : "Missing"}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-fg-muted">{value || "Not recorded. Do not infer."}</p>
        </div>)}
    </div>
    <p className="mt-3 text-xs leading-5 text-fg-muted">Counterfactual to investigate: Would the same choice have been made if the documented constraints, available information, or decision authority had been different? This is a question, not a prediction.</p>
    {record.outcome && <p className="mt-2 text-xs leading-5 text-fg-muted">Hindsight check: Compare the original recorded rationale with the later outcome. Do not rewrite the rationale to make it appear more accurate.</p>}
  </details>;
}

function saveCase(mpId: string, record: ProfessionalDecisionCase) {
  setState(s => ({
    ...s,
    mindprints: s.mindprints.map(m => m.id !== mpId ? m : {
      ...m, updatedAt: new Date().toISOString(),
      decisionCases: [...normalizeDecisionCases(m.decisionCases).filter(c => c.id !== record.id), record],
    }),
  }));
  audit("Saved voluntarily recorded professional decision", mpId);
}
function deleteCase(mpId: string, caseId: string) {
  setState(s => ({
    ...s,
    mindprints: s.mindprints.map(m => m.id !== mpId ? m : {
      ...m, updatedAt: new Date().toISOString(),
      decisionCases: normalizeDecisionCases(m.decisionCases).filter(c => c.id !== caseId),
    }),
  }));
  audit("Deleted professional decision case", mpId);
}
export function DecisionEvidenceLabPanel({ mp, model, expanded = false, readOnly = false }: { mp: Mindprint; model: Model; expanded?: boolean; readOnly?: boolean }) {
  const lab = useMemo(() => buildDecisionLab(mp, model), [mp, model]);
  const [tab, setTab] = useState<Tab>("Hypothesis stress test");
  const [form, setForm] = useState<CaseFields>(empty);
  const [editId, setEditId] = useState<string | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [message, setMessage] = useState("");
  const input = (key: keyof CaseFields, value: string) =>
    setForm(x => ({ ...x, [key]: value }));
  const reset = () => { setEditId(null); setForm(empty); setAuthorized(false); };
  const load = (item: ProfessionalDecisionCase) => {
    setEditId(item.id);
    setForm(Object.fromEntries(Object.keys(empty).map(k => [k, item[k as keyof CaseFields]])) as CaseFields);
    setAuthorized(false);
    setTab("Decision ledger");
  };
  const save = () => {
    if (readOnly) return;
    if (!authorized) { setMessage("Confirm that you are authorized to record this professional decision."); return; }
    if (!form.title.trim() || !form.decision.trim()) {
      setMessage("Add a decision title and what actually happened."); return;
    }
    if (form.date.trim() && Number.isNaN(Date.parse(form.date))) {
      setMessage("Enter a valid date or leave the date blank."); return;
    }
    const now = new Date().toISOString();
    const previous = lab.cases.find(x => x.id === editId);
    const record: ProfessionalDecisionCase = {
      id: editId || uid("case"), ...form,
      sourceStatus: /^https?:\/\/[^ ]+\.[^ ]+/.test(form.evidenceUrl) ? "documented" : "user_provided",
      createdAt: previous?.createdAt || now, updatedAt: now,
    };
    const valid = normalizeDecisionCases([record])[0];
    if (!valid) { setMessage("Please check the title and actual decision."); return; }
    saveCase(mp.id, valid);
    setMessage("Decision added to the Mindprint. Its contents remain user supplied, not independently verified.");
    reset();
  };
  return <Panel eyebrow="Cross-disciplinary decision research / Evidence review" title="Decision & Evidence Lab">
    <p className="max-w-3xl text-sm leading-6 text-fg-muted">
      Combine forensic source tracing, alternative-hypothesis testing, organizational context and recorded decisions.
      This lab looks for explanations that survive counterexamples, not a hidden psychological diagnosis.
      It should not be used as an automated hiring or other high-impact personal scoring tool.
    </p>
    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {[
        ["Potential source families", lab.audit.families],
        ["Unique observed excerpts", lab.audit.uniquePassages],
        ["Recorded decisions", lab.audit.documentedDecisions],
        ["Outcomes documented", lab.audit.outcomeRecorded],
      ].map(([label, n]) => <div key={label} className="rounded border border-line p-3">
        <div className="font-mono text-[10px] uppercase text-fg-muted">{label}</div>
        <div className="mt-1 text-xl font-semibold tabular-nums">{n}</div>
      </div>)}
    </div>
    <div className="no-print mt-5 flex flex-wrap gap-2 border-b border-line pb-3" role="tablist" aria-label="Decision and evidence lab">
      {tabs.map(name => <button type="button" key={name} role="tab" aria-selected={tab===name}
        onClick={() => setTab(name)}
        className={"rounded border px-3 py-2 text-xs " + (tab===name ? "border-amber text-amber" : "border-line text-fg-muted hover:text-fg")}>{name}</button>)}
    </div>
    {(expanded || tab === "Hypothesis stress test") && <section role="tabpanel" className="mt-4">${expanded && <h3 className="mb-3 text-lg font-medium">Hypothesis stress test</h3>}
      <p className="mb-4 text-xs leading-5 text-fg-muted">Research principle: look for explanations besides personality, and ask what would prove the preferred explanation wrong. A matched phrase does not establish a cause.</p>
      <div className="grid gap-3 md:grid-cols-2">{lab.challenges.filter(h => h.matchedExcerpts > 0).map(h => <article className="rounded border border-line p-4" key={h.id}>
        <h3 className="text-sm font-medium text-amber">{h.statement}</h3>
        <p className="mt-2 text-sm leading-6">{h.explanation}</p>
        <p className="mt-2 font-mono text-[11px] text-fg-muted">{h.matchedExcerpts} matching source excerpts · {h.status === "decision_examples_available" ? "Decision records available to inspect" : h.status === "communication_only" ? "Communication examples only" : "Unsupported"}</p>
        <div className="mt-3 text-xs font-medium">Other explanations</div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-fg-muted">{h.otherExplanations.map(x => <li key={x}>{x}</li>)}</ul>
        <div className="mt-3 rounded border border-line bg-panel p-3">
          <div className="flex items-center gap-2 text-xs text-amber"><GitCompare className="h-4 w-4"/> Potential falsification test</div>
          <p className="mt-2 text-xs leading-5">{h.diagnosticQuestion}</p>
          <p className="mt-2 text-xs leading-5 text-fg-muted">Test with: {h.testableBy}</p>
        </div>
      </article>)}</div>
    </section>}
    {(expanded || tab === "Decision ledger") && <section role="tabpanel" className="mt-4">${expanded && <h3 className="mb-3 text-lg font-medium">Decision ledger</h3>}
      <p className="mb-3 text-xs leading-5 text-fg-muted">Voluntarily record an authorized professional decision, the contemporaneous reasons, alternative options, and what happened later. Source links are references, not automatically verified proof. Do not upload sensitive personal details.</p>
      {!!lab.cases.length && <div className="space-y-3">{lab.cases.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(c => <article className="rounded border border-line p-3" key={c.id}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0"><h3 className="font-medium">{c.title}</h3><p className="font-mono text-[11px] text-fg-muted">{c.date || "Date not recorded"} · User-entered professional decision</p></div>
          {!readOnly && <div className="no-print flex gap-2">
            <button type="button" className="rounded border border-line px-2 py-1 text-xs text-amber" onClick={() => { load(c); setMessage(""); }}>Edit</button>
            <button type="button" className="rounded border border-line px-2 py-1 text-xs text-fg-muted" aria-label={"Delete " + c.title}
              onClick={() => { if (window.confirm("Delete this decision record?")) { deleteCase(mp.id, c.id); if (editId===c.id) reset(); } }}><Trash2 className="h-3.5 w-3.5"/></button>
          </div>}
        </div>
        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          {[["Context",c.situation],["Alternatives",c.alternatives],["Constraints",c.constraints],["Reason documented",c.reason],["Actual decision",c.decision],["Observed outcome",c.outcome]]
            .filter(([,value])=>Boolean(value)).map(([label,value])=><div key={label} className="min-w-0"><span className="font-mono text-[10px] text-amber">{label}</span><p className="mt-1 whitespace-pre-wrap break-words leading-5">{value}</p></div>)}
        </div>
        <DecisionTrace record={c} />
        {!!c.evidenceUrl && <a className="mt-3 block break-all text-xs text-amber underline" href={c.evidenceUrl} target="_blank" rel="noreferrer">Open user supplied source reference</a>}
      </article>)}</div>}
      {!readOnly && <form className="no-print mt-5 space-y-3 border-t border-line pt-4" onSubmit={e=>{e.preventDefault();save();}}>
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-medium"><Plus className="h-4 w-4 text-amber"/>{editId ? "Edit professional decision" : "Record professional decision"}</h3>
          {!!editId && <button type="button" className="text-xs text-amber underline" onClick={reset}>Cancel edit</button>}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {fields.map(f => <label key={f.key} className={"block min-w-0 text-xs "+(f.rows ? "md:col-span-2" : "")}>
            <span className="mb-1 block text-fg-muted">{f.label}</span>
            {f.rows ? <textarea rows={f.rows} className={inputCls} value={form[f.key]} onChange={e=>input(f.key,e.target.value)} placeholder={f.placeholder} maxLength={4000}/> :
              <input className={inputCls} value={form[f.key]} onChange={e=>input(f.key,e.target.value)} placeholder={f.placeholder} maxLength={f.key==="evidenceUrl"?1000:180}/>}
          </label>)}
        </div>
        <label className="flex items-start gap-2 text-xs leading-5 text-fg-muted">
          <input type="checkbox" className="mt-1" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/>
          <span>I am authorized to record this professional decision, and I understand this will be saved in this private workspace.</span>
        </label>
        <button className="inline-flex items-center gap-2 rounded border border-amber px-3 py-2 text-xs text-amber hover:bg-amber/10" type="submit"><ShieldCheck className="h-4 w-4"/>{editId ? "Save changes" : "Add decision to casebook"}</button>
        {message && <p aria-live="polite" className="text-xs text-fg-muted">{message}</p>}
      </form>}
    </section>}
    {(expanded || tab === "Source independence") && <section role="tabpanel" className="mt-4">${expanded && <h3 className="mb-3 text-lg font-medium">Source independence</h3>}
      <p className="mb-4 text-xs leading-5 text-fg-muted">Publisher domain and identical cited text create potential source families. Multiple websites quoting the same passage do not count as independent evidence. Groups are heuristic, not verified syndication networks.</p>
      <div className="space-y-3">{lab.sourceFamilies.map(f => <article key={f.id} className="rounded border border-line p-3">
        <div className="flex flex-wrap justify-between gap-2"><h3 className="text-sm font-medium text-amber">{f.label}</h3>
          <span className="font-mono text-[11px] text-fg-muted">{f.sourceIds.length} sources · {f.duplicates} repeat copies · {f.excerptCount} distinct passages</span></div>
        <p className="mt-2 text-xs leading-5 text-fg-muted">{f.caveat}</p>
        <details className="mt-2 text-xs"><summary className="cursor-pointer text-amber">View source IDs</summary>
          <ul className="mt-2 space-y-1 break-all text-fg-muted">{f.sourceIds.map(id=><li key={id}>{id}</li>)}</ul></details>
      </article>)}</div>
      {!lab.sourceFamilies.length && <p className="text-xs text-fg-muted">No source families. Add authorized source material to start reviewing independence.</p>}
    </section>}
    {(expanded || tab === "Missing evidence") && <section role="tabpanel" className="mt-4">${expanded && <h3 className="mb-3 text-lg font-medium">Missing evidence</h3>}
      <p className="mb-3 text-xs leading-5 text-fg-muted">The highest-value next investigation is often the one that can overturn the current explanation, rather than one more quote that agrees with it.</p>
      <div className="space-y-3">{lab.informationGaps.map((g,i)=><article className="rounded border border-line p-4" key={g.id}>
        <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-medium">{i+1}. {g.title}</h3><span className="font-mono text-[10px] text-amber">{g.value} priority</span></div>
        <p className="mt-2 text-sm">{g.question}</p>
        <p className="mt-2 text-xs leading-5 text-fg-muted">Why: {g.reason}</p>
        <p className="mt-1 text-xs leading-5 text-fg-muted">Next: {g.followUp}</p>
      </article>)}</div>
      <div className="mt-4 rounded border border-line p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-amber"><FileSearch className="h-4 w-4"/> Context warnings</div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-fg-muted">{lab.contextWarnings.map(x=><li key={x}>{x}</li>)}</ul>
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-fg-muted"><CheckCircle2 className="h-4 w-4 text-amber"/> No numerical probability is assigned to someone's private thoughts or mental state.</p>
    </section>}
  </Panel>;
}

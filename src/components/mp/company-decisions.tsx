import { useState } from "react";
import type { CompanyWorkspace } from "@/lib/mindprint/types";
import { uid } from "@/lib/mindprint/store";

export function CompanyDecisions({ workspace, onSave }: { workspace: CompanyWorkspace; onSave: (next: CompanyWorkspace) => void }) {
  const [title, setTitle] = useState("");
  const [rationale, setRationale] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [outcomeFor, setOutcomeFor] = useState("");
  const [measure, setMeasure] = useState("");
  const [baseline, setBaseline] = useState("");
  const [actual, setActual] = useState("");
  const [unit, setUnit] = useState("");
  const records = workspace.decisionLedger ?? [];
  const input = "w-full rounded border border-line bg-panel-2 p-3 text-sm";
  function addDecision() {
    if (!title.trim() || !rationale.trim()) return;
    onSave({ ...workspace, updatedAt: new Date().toISOString(), decisionLedger: [...records, {
      id: uid("decision"), title: title.trim(), rationale: rationale.trim(), evidenceNote: evidenceNote.trim(),
      createdAt: new Date().toISOString(), outcomes: [],
    }] });
    setTitle(""); setRationale(""); setEvidenceNote("");
  }
  function addOutcome() {
    const b = Number(baseline), a = Number(actual);
    if (!outcomeFor || !measure.trim() || !baseline.trim() || !actual.trim() || !unit.trim() || !Number.isFinite(b) || !Number.isFinite(a)) return;
    onSave({ ...workspace, updatedAt: new Date().toISOString(), decisionLedger: records.map(d => d.id === outcomeFor ? {
      ...d, outcomes: [...d.outcomes, { id: uid("outcome"), measure: measure.trim(), baseline: b, actual: a, unit: unit.trim(), measuredAt: new Date().toISOString() }],
    } : d) });
    setMeasure(""); setBaseline(""); setActual(""); setUnit(""); setOutcomeFor("");
  }
  return <section className="space-y-6">
    <div><h2 className="text-2xl">Decisions &amp; Outcomes</h2><p className="mt-2 text-sm text-fg-muted">Record decisions and measurable results. Outcomes show observed change, not proof that the decision caused it. These records currently use company workspace storage.</p></div>
    <form className="space-y-3 border border-line p-4" onSubmit={e => { e.preventDefault(); addDecision(); }}>
      <h3 className="font-semibold">Record a decision</h3>
      <label className="block text-xs text-fg-muted">Decision title<input className={input} value={title} onChange={e => setTitle(e.target.value)} required maxLength={180}/></label>
      <label className="block text-xs text-fg-muted">Reason and alternatives considered<textarea className={input} value={rationale} onChange={e => setRationale(e.target.value)} required maxLength={2000}/></label>
      <label className="block text-xs text-fg-muted">Evidence reference or source note<textarea className={input} value={evidenceNote} onChange={e => setEvidenceNote(e.target.value)} maxLength={2000}/></label>
      <button className="border border-amber px-4 py-2 text-sm text-amber" type="submit">Save decision</button>
    </form>
    <form className="space-y-3 border border-line p-4" onSubmit={e => { e.preventDefault(); addOutcome(); }}>
      <h3 className="font-semibold">Record a measured outcome</h3>
      <select className={input} aria-label="Decision" value={outcomeFor} onChange={e => setOutcomeFor(e.target.value)} required><option value="">Choose decision</option>{records.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}</select>
      <label className="block text-xs text-fg-muted">Measure<input className={input} value={measure} onChange={e => setMeasure(e.target.value)} required/></label>
      <div className="grid gap-3 sm:grid-cols-3"><label className="text-xs text-fg-muted">Baseline<input type="number" step="any" className={input} value={baseline} onChange={e => setBaseline(e.target.value)} required/></label><label className="text-xs text-fg-muted">Actual<input type="number" step="any" className={input} value={actual} onChange={e => setActual(e.target.value)} required/></label><label className="text-xs text-fg-muted">Unit<input className={input} value={unit} onChange={e => setUnit(e.target.value)} required/></label></div>
      <button className="border border-amber px-4 py-2 text-sm text-amber" type="submit">Save outcome</button>
    </form>
    <div className="space-y-3">{records.map(d => <article key={d.id} className="border border-line p-4"><h3 className="font-semibold">{d.title}</h3><p className="mt-2 text-sm text-fg-muted">{d.rationale}</p><p className="mt-2 text-xs text-fg-dim">Evidence note: {d.evidenceNote || "Not supplied; needs verification"}</p><p className="mt-1 text-xs text-fg-dim">Recorded {new Date(d.createdAt).toLocaleDateString()}</p>{d.outcomes.map(o => <p key={o.id} className="mt-3 border-t border-line pt-2 text-sm">{o.measure}: {o.baseline} → {o.actual} {o.unit} · {new Date(o.measuredAt).toLocaleDateString()}</p>)}</article>)}</div>
  </section>;
}

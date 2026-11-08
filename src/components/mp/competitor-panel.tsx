import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Panel, btnGhost, inputCls } from "./kit";
import { findCompanyCompetitors } from "@/lib/mindprint/competitors.functions";
import { competitionSubjectKey, emptyLandscape, hasCompany, partnershipDM, savedLandscape, type CompetitiveLandscape, type CompetitionCitation, type CompetitionSubject } from "@/lib/mindprint/competitors";
import { setState } from "@/lib/mindprint/store";
import type { Mindprint } from "@/lib/mindprint/types";

function Citations({ items }: { items: CompetitionCitation[] }) {
  return <ul className="mt-2 space-y-2 text-xs text-fg-muted">{items.map((c, i) => <li key={c.url + i} className="min-w-0 break-words">
    <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-amber underline">{c.title}</a>
    <blockquote className="mt-1 border-l border-line pl-2">“{c.quote}”</blockquote>
  </li>)}</ul>;
}
export function CompetitorPanel({ subject, value, onResult, auto = true, readOnly = false }: {
  subject: CompetitionSubject; value?: CompetitiveLandscape; onResult?: (result: CompetitiveLandscape) => void; auto?: boolean; readOnly?: boolean;
}) {
  const research = useServerFn(findCompanyCompetitors);
  const key = competitionSubjectKey(subject);
  const saved = savedLandscape(value, subject);
  const [local, setLocal] = useState<CompetitiveLandscape>();
  const [busyKey, setBusyKey] = useState("");
  const [draft, setDraft] = useState("");
  const sequence = useRef(0);
  const currentKey = useRef(key); currentKey.current = key;
  const onResultRef = useRef(onResult); onResultRef.current = onResult;
  const result = saved || savedLandscape(local, subject);
  const busy = busyKey === key;
  async function run() {
    if (readOnly || busy) return;
    const ticket = ++sequence.current;
    setBusyKey(key);
    let next: CompetitiveLandscape;
    try { next = await research({ data: { name: subject.name, company: subject.company, role: subject.role || "" } }); }
    catch { next = emptyLandscape(subject, "unavailable", "Competitive research is unavailable. Your scan is preserved. Retry when your workspace and research providers are available."); }
    if (ticket !== sequence.current || currentKey.current !== key) return;
    setLocal(next); setBusyKey(""); onResultRef.current?.(next);
  }
  useEffect(() => {
    if (!auto || readOnly || saved || !subject.name.trim() || !hasCompany(subject.company)) return;
    const timer = setTimeout(() => { void run(); }, 1000);
    return () => { clearTimeout(timer); sequence.current++; };
    // A research result is cached with the subject; retry is explicit.
  }, [key, auto, readOnly, !!saved]);
  const generated = partnershipDM(subject, result);
  useEffect(() => { setDraft(generated); }, [generated]);
  const visible = result || emptyLandscape(subject, hasCompany(subject.company) ? "insufficient_data" : "no_company",
    hasCompany(subject.company) ? "Competitive research has not been completed for this company." : "No company detected. Add the current employer to research competitors.");
  return <div className="space-y-4" data-competition-status={busy ? "loading" : visible.status}>
    <Panel title="Top 3 Competitors" eyebrow={subject.company || "Company not detected"} action={!readOnly && <button type="button" className={btnGhost} disabled={busy || !hasCompany(subject.company) || !subject.name.trim()} onClick={() => void run()}>{busy ? "Researching…" : result ? "Refresh competitors" : "Research competitors"}</button>}>
      <p role="status" className="text-sm text-fg-muted">{busy ? "Checking public pages for direct competition and market overlap. You can continue your person scan." : visible.message}</p>
      {result && <p className="mt-2 text-xs text-fg-dim">Researched {new Date(result.researchedAt).toLocaleString()} · {result.competitors.length}/3 supported direct competitors</p>}
      {result?.companyEvidence.length ? <details className="mt-3"><summary className="cursor-pointer text-xs text-amber">Company identity evidence</summary><Citations items={result.companyEvidence} /></details> : null}
      <ol className="mt-4 space-y-4">{visible.competitors.map((firm, i) => <li key={firm.name} className="min-w-0 rounded border border-line p-3 break-words">
        <h3 className="font-medium">{i + 1}. {firm.name} <span className="text-xs text-amber">Direct competitor</span></h3>
        <p className="mt-1 text-sm">{firm.reason}</p>
        <Citations items={firm.competitionEvidence} />
        {(["offering", "customers", "market"] as const).map(k => <details key={k} className="mt-2"><summary className="cursor-pointer text-sm capitalize">{k}: {firm[k].text}</summary><Citations items={firm[k].evidence} /></details>)}
      </li>)}</ol>
      {visible.similarFirms.length > 0 && <details className="mt-4"><summary className="cursor-pointer text-sm">Similar firms — direct competition not verified ({visible.similarFirms.length})</summary>
        <ul className="mt-2 space-y-3">{visible.similarFirms.map(firm => <li key={firm.name} className="break-words text-sm"><strong>{firm.name}</strong> · {firm.reason}
          {(["offering", "customers", "market"] as const).map(k => <div key={k} className="mt-2">{firm[k].text}<Citations items={firm[k].evidence} /></div>)}
        </li>)}</ul></details>}
      <p className="mt-4 text-xs text-fg-dim">Public evidence can be incomplete or change. Similar industry alone does not establish competition. These findings are separate from the person's behavioral evidence.</p>
    </Panel>
    {!readOnly && <Panel title="Partnership DM" eyebrow="Review, personalize and copy">
      {visible.status !== "complete" && <p className="mb-2 text-xs text-fg-muted">The draft only names verified competitors. No unsupported companies or success claims are added.</p>}
      <textarea aria-label="Personalized partnership DM" className={inputCls + " min-h-72 whitespace-pre-wrap"} value={draft} onChange={e => setDraft(e.target.value)} />
      <div className="mt-2 flex gap-2"><button type="button" className={btnGhost} onClick={async () => {
        try { await navigator.clipboard.writeText(draft); toast.success("Partnership DM copied."); }
        catch { toast.info("Select the message text and copy it manually."); }
      }}>Copy partnership DM</button><button type="button" className={btnGhost} onClick={() => setDraft(generated)}>Reset draft</button></div>
    </Panel>}
  </div>;
}
export function SavedCompetitorPanel({ mp, readOnly = false }: { mp: Mindprint; readOnly?: boolean }) {
  return <CompetitorPanel key={mp.id + competitionSubjectKey(mp.subject)} subject={mp.subject} value={mp.competitiveLandscape} readOnly={readOnly} auto={!readOnly && !mp.demo}
    onResult={result => setState(s => ({ ...s, mindprints: s.mindprints.map(m => m.id === mp.id && competitionSubjectKey(m.subject) === result.subjectKey
      ? { ...m, competitiveLandscape: result, updatedAt: new Date().toISOString() } : m) }))} />;
}

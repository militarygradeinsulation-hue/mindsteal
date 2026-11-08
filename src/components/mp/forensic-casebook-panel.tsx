import { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, ClipboardList, FileSearch, Fingerprint, SearchCheck, ShieldAlert } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { buildForensicCasebook, type EvidenceFit } from "@/lib/mindprint/forensic-casebook";
import { Panel } from "./kit";

const tabs = [
  { id: "hypotheses", label: "Competing explanations" },
  { id: "matrix", label: "Evidence matrix" },
  { id: "timeline", label: "Timeline" },
  { id: "sources", label: "Source audit" },
  { id: "questions", label: "Next questions" },
] as const;
type Tab = typeof tabs[number]["id"];
const fitLabel: Record<EvidenceFit, string> = {
  distinct: "More specific", shared: "Compatible", unrelated: "No match",
};
const fitClass: Record<EvidenceFit, string> = {
  distinct: "border-amber/50 bg-amber/10 text-amber",
  shared: "border-line-strong text-fg-muted",
  unrelated: "border-line text-fg-dim",
};

async function exportForensicManifest(mp: Mindprint, data: ReturnType<typeof buildForensicCasebook>) {
  if (!window.crypto?.subtle) throw new Error("Secure browser context required for SHA-256.");
  const sourceDigests = await Promise.all(mp.sources.map(async source => {
    const encoded = new TextEncoder().encode(source.text || "");
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return {
      sourceId: source.id, sourceName: source.name, sourceUrl: source.url || null,
      sourceDateAsProvided: source.date,
      textSha256: Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join(""),
    };
  }));
  const payload = {
    schema: "mindprint-forensic-casebook-v1",
    exportedAt: new Date().toISOString(),
    subjectReference: { name: mp.subject.name, company: mp.subject.company, mindprintId: mp.id },
    integrityMethod: "SHA-256 of the source text at export time; hashes do not independently authenticate authorship or original publication date.",
    sourceDigests, ...data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "mindprint-forensic-casebook-" + mp.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 50) + ".json";
  document.body.appendChild(anchor);
  anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 2000);
}

export function ForensicCasebookPanel({ mp, model, expanded = false }: { mp: Mindprint; model: Model; expanded?: boolean }) {
  const data = useMemo(() => buildForensicCasebook(mp, model), [mp, model]);
  const [tab, setTab] = useState<Tab>("hypotheses");
  const [selected, setSelected] = useState("all");
  const rows = useMemo(() => expanded || selected === "all" ? data.matrix :
    data.matrix.filter(e => e.fits[selected] !== "unrelated"), [data.matrix, selected, expanded]);

  return <Panel eyebrow="Forensic research / Evidence-first" title="Forensic Casebook">
    <p className="max-w-3xl text-sm leading-6 text-fg-muted">
      A case file for investigating professional decision patterns. Multiple explanations can fit the same evidence.
      Follow the source trail, find alternative accounts, and test explanations against actual decisions. This does not establish anyone's concealed private motives or diagnose them.
    </p>

    <div className="no-print mt-4 flex justify-end">
      <button type="button" className="rounded border border-amber/60 px-3 py-2 text-xs font-medium text-amber hover:bg-amber/10"
        onClick={() => void exportForensicManifest(mp, data).catch(error => window.alert(error instanceof Error ? error.message : "Could not export the casebook."))}>
        Export casebook and SHA-256 source manifest
      </button>
    </div>
    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Evidence audit totals">
      {[
        ["Saved sources", data.audit.totalSources],
        ["Unique excerpts", data.audit.uniqueExcerpts],
        ["Repeated copies", data.audit.duplicateExcerpts],
        ["Attributed outlets", data.audit.attributedOutlets],
      ].map(([label, value]) => <div key={label} className="rounded border border-line bg-panel p-3">
        <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">{label}</div>
        <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      </div>)}
    </div>
    {!!data.flags.length && <details className="mt-4 rounded border border-amber/40 p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium text-amber"><ShieldAlert className="h-4 w-4" /> Evidence limitations ({data.flags.length})</summary>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-xs leading-5 text-fg-muted">{data.flags.map(f => <li key={f}>{f}</li>)}</ul>
    </details>}

    <div className="no-print mt-5 flex flex-wrap gap-2 border-b border-line pb-3" role="tablist" aria-label="Forensic casebook sections">
      {tabs.map(t => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
        className={"rounded border px-3 py-2 text-xs " + (tab === t.id ? "border-amber text-amber" : "border-line text-fg-muted hover:text-fg")}>{t.label}</button>)}
    </div>

    {(expanded || tab === "hypotheses") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Alternative hypotheses</h3>}
      <p className="mb-4 text-xs leading-5 text-fg-muted">ACH-inspired comparison: “More specific” means the observation matches only one of these four explanation families. It does not establish a cause, calibrated probability or hidden psychological truth.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {data.hypotheses.map(h => <article key={h.id} className="rounded border border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-amber">{h.label}</h3>
            <SearchCheck className="h-4 w-4 shrink-0 text-fg-muted" />
          </div>
          <p className="mt-2 text-sm leading-6">{h.explanation}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
            <span className="rounded border border-line px-2 py-1">{h.compatible} compatible excerpts</span>
            <span className="rounded border border-line px-2 py-1">{h.specific} more specific</span>
            <span className="rounded border border-line px-2 py-1">{h.outlets} known outlets</span>
          </div>
          <p className="mt-3 text-xs leading-5 text-fg-muted"><strong className="text-fg">Alternative explanation:</strong> {h.limitation}</p>
          <div className="mt-3 rounded border border-line bg-panel p-3 text-xs leading-5">
            <div className="mb-1 font-mono text-[10px] uppercase text-amber">Discriminating question</div>{h.question}
          </div>
          <button className="no-print mt-3 text-xs text-amber underline" type="button"
            onClick={() => { setSelected(h.id); setTab("matrix"); }}>Inspect supporting excerpts</button>
        </article>)}
      </div>
    </section>}

    {(expanded || tab === "matrix") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Complete source-to-hypothesis matrix</h3>}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fg-muted">Each row represents a deduplicated cited excerpt, not a verified decision.</p>
        {!expanded && <select aria-label="Filter hypothesis" className="max-w-full rounded border border-line bg-panel px-3 py-2 text-xs" value={selected}
          onChange={e => setSelected(e.target.value)}>
          <option value="all">All evidence</option>
          {data.hypotheses.map(h => <option key={h.id} value={h.id}>{h.label}</option>)}
        </select>}
      </div>
      <div className="space-y-3 md:hidden" aria-label="Evidence matrix mobile cards">
        {(expanded ? rows : rows.slice(0, 40)).map((row, index) => <article key={row.id} className="min-w-0 overflow-hidden rounded-lg border border-line bg-panel-2 p-4">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-amber">Evidence {index + 1}</p>
              <h4 className="mt-1 break-words text-sm font-semibold leading-6">{row.source}</h4>
              <p className="mt-1 break-words text-xs leading-5 text-fg-muted">{row.date} · {row.outlet}</p>
            </div>
          </div>
          <details className="mt-3 min-w-0 rounded-md border border-line bg-black/20 p-3">
            <summary className="cursor-pointer text-xs font-semibold text-amber">Read cited excerpt</summary>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-fg-muted">“{row.excerpt}”</p>
          </details>
          <div className="mt-4 space-y-2" aria-label="Hypothesis comparison">
            {data.hypotheses.map(h => <div key={h.id} className="flex min-w-0 items-center justify-between gap-3 border-b border-line/70 py-2 last:border-b-0">
              <span className="min-w-0 flex-1 break-words text-xs leading-5 text-fg-muted">{h.label}</span>
              <span className={"shrink-0 rounded border px-2 py-1 text-[10px] font-medium " + fitClass[row.fits[h.id]]}>{fitLabel[row.fits[h.id]]}</span>
            </div>)}
          </div>
        </article>)}
      </div>
      <div className="hidden min-w-0 overflow-x-auto rounded border border-line md:block">

        <table className="w-full min-w-[760px] table-fixed text-left text-xs">
          <thead className="border-b border-line bg-panel text-fg-muted"><tr>
            <th className="w-[32%] break-words p-3 font-medium">Source / excerpt</th>
            {data.hypotheses.map(h => <th key={h.id} className="break-words p-3 font-medium">{h.label}</th>)}
          </tr></thead>
          <tbody>{(expanded ? rows : rows.slice(0, 40)).map(row => <tr key={row.id} className="border-b border-line align-top">
            <td className="min-w-0 break-words p-3">
              <details><summary className="cursor-pointer font-medium">{row.source}</summary>
                <p className="mt-2 whitespace-pre-wrap break-words text-fg-muted">“{row.excerpt}”</p>
                <p className="mt-2 font-mono text-[10px] text-fg-dim">{row.date} · {row.outlet}</p>
              </details>
            </td>
            {data.hypotheses.map(h => <td key={h.id} className="break-words p-2">
              <span className={"inline-flex rounded border px-2 py-1 text-[10px] " + fitClass[row.fits[h.id]]}>{fitLabel[row.fits[h.id]]}</span>
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length && <p className="p-4 text-xs text-fg-muted">No evidence matches this hypothesis. An empty cell does not disprove it.</p>}
      {!expanded && rows.length > 40 && <p className="mt-2 text-xs text-fg-muted">Displaying 40 of {rows.length} evidence rows for readability.</p>}
    </section>}

    {(expanded || tab === "timeline") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Chronology and source events</h3>}
      <p className="mb-4 text-xs text-fg-muted">A reconstruction of available publication dates and saved snapshots, not verified dates for the events discussed.</p>
      <ol className="space-y-3">
        {data.timeline.map(event => <li key={event.id} className="flex gap-3 border-l-2 border-amber/50 pl-4">
          <CalendarClock className="mt-1 h-4 w-4 shrink-0 text-amber" />
          <div className="min-w-0"><div className="font-mono text-[11px] text-amber">{event.date} · {event.type}</div>
            <h3 className="mt-1 break-words text-sm font-medium">{event.title}</h3>
            <p className="mt-1 text-xs leading-5 text-fg-muted">{event.explanation}</p>
            {event.url && <a href={event.url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-xs text-amber underline">Open source</a>}
          </div>
        </li>)}
      </ol>
      {!data.timeline.length && <p className="text-sm text-fg-muted">No valid dated sources or snapshots yet.</p>}
    </section>}

    {(expanded || tab === "sources") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Source integrity audit</h3>}
      <p className="mb-3 text-xs text-fg-muted">Source URL, date, authorship and content integrity are separate checks. A public URL does not itself establish that the subject wrote the material.</p>
      <div className="space-y-3">{data.sources.map(s => <article key={s.id} className="rounded border border-line p-3">
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2"><Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
            <div className="min-w-0">
              <h3 className="break-words text-sm font-medium">{s.label}</h3>
              <p className="mt-1 font-mono text-[10px] text-fg-muted">{s.date} · {s.type} · {s.verification} · {s.excerptCount} excerpts</p>
            </div>
          </div>
          {s.url ? <a href={s.url} rel="noreferrer" target="_blank" className="break-all text-xs text-amber underline">Open original</a> : <span className="text-xs text-fg-dim">Local source</span>}
        </div>
        {!!s.flags.length && <ul className="mt-2 list-disc pl-5 text-xs text-fg-muted">{s.flags.map(f => <li key={f}>{f}</li>)}</ul>}
        {!s.flags.length && <div className="mt-2 flex items-center gap-1.5 text-xs text-fg-muted"><CheckCircle2 className="h-3.5 w-3.5" /> Basic provenance fields present; authorship not independently verified.</div>}
      </article>)}</div>
      {!data.sources.length && <p className="text-sm text-fg-muted">No saved sources in this Mindprint.</p>}
    </section>}

    {(expanded || tab === "questions") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Further investigative questions</h3>}
      <div className="mb-3 flex items-center gap-2 text-sm"><ClipboardList className="h-4 w-4 text-amber" /> Questions designed to distinguish alternative explanations</div>
      <ol className="list-decimal space-y-3 pl-5 text-sm leading-6">{data.nextQuestions.map(q => <li key={q}>{q}</li>)}</ol>
      <p className="mt-4 text-xs text-fg-muted">Review answers voluntarily supplied by the subject and update the case file. Never mistake an unanswered question for an admission.</p>
    </section>}

    <div className="mt-5 flex gap-2 border-t border-line pt-3 text-xs text-fg-muted">
      <FileSearch className="h-4 w-4 shrink-0 text-amber" />
      <p className="leading-5">{data.methodologicalNote}</p>
    </div>
  </Panel>;
}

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
  distinct: "More specific", shared: "Compatible", unrelated: "",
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
  const [tab, setTab] = useState<Tab>("matrix");
  const [selected, setSelected] = useState("all");
  const supported = data.hypotheses.filter(h => h.compatible > 0);
  const rows = useMemo(() => expanded || selected === "all" ? data.matrix :
    data.matrix.filter(e => e.fits[selected] !== "unrelated"), [data.matrix, selected, expanded]);
  const visibleTabs = tabs.filter(t => t.id === "hypotheses" ? supported.length > 0 : t.id === "matrix" ? data.matrix.length > 0 : t.id === "timeline" ? data.timeline.length > 0 : t.id === "sources" ? data.sources.length > 0 : supported.length > 0);
  const activeTab = visibleTabs.some(t => t.id === tab) ? tab : visibleTabs[0]?.id;
  if (!visibleTabs.length) return null;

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
      ].filter(([, value]) => Number(value) > 0).map(([label, value]) => <div key={label} className="rounded border border-line bg-panel p-3">
        <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">{label}</div>
        <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      </div>)}
    </div>
    {!!data.flags.length && <details className="mt-4 rounded border border-amber/40 p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium text-amber"><ShieldAlert className="h-4 w-4" /> Evidence limitations ({data.flags.length})</summary>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-xs leading-5 text-fg-muted">{data.flags.map(f => <li key={f}>{f}</li>)}</ul>
    </details>}

    <div className="no-print mt-5 flex flex-wrap gap-2 border-b border-line pb-3" role="tablist" aria-label="Forensic casebook sections">
      {visibleTabs.map(t => <button key={t.id} type="button" role="tab" aria-selected={activeTab === t.id} onClick={() => setTab(t.id)}
        className={"rounded border px-3 py-2 text-xs " + (activeTab === t.id ? "border-amber text-amber" : "border-line text-fg-muted hover:text-fg")}>{t.label}</button>)}
    </div>

    {supported.length > 0 && (expanded || activeTab === "hypotheses") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Alternative hypotheses</h3>}
      <p className="mb-4 text-xs leading-5 text-fg-muted">ACH-inspired comparison: “More specific” means the observation matches only one of these four explanation families. It does not establish a cause, calibrated probability or hidden psychological truth.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {supported.map(h => <article key={h.id} className="rounded border border-line p-4">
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

    {data.matrix.length > 0 && (expanded || activeTab === "matrix") && <section role="tabpanel" className="mt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-medium">Evidence and professional context</h3>
        {!expanded && supported.length > 0 && <select aria-label="Filter evidence by theme" className="max-w-full rounded border border-line bg-panel px-3 py-2 text-xs" value={selected} onChange={e => setSelected(e.target.value)}>
          <option value="all">All findings</option>
          {supported.map(h => <option key={h.id} value={h.id}>{h.label}</option>)}
        </select>}
      </div>
      <p className="mb-3 text-xs text-fg-muted">Original cited passages and relevant professional themes. A theme match is not proof of an actual decision or personal trait.</p>
      <div className="space-y-3" aria-label="Evidence findings">
        {rows.map(row => {
          const themes = supported.filter(h => row.fits[h.id] === "distinct" || row.fits[h.id] === "shared");
          return <article key={row.id} className="min-w-0 rounded border border-line bg-panel-2 p-3 sm:p-4">
            <h4 className="text-sm font-semibold text-amber">{row.context}</h4>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">“{row.excerpt}”</p>
            {themes.length > 0 && <div className="mt-3 flex flex-wrap gap-2" aria-label="Relevant themes">{themes.map(h => <span key={h.id} className={"rounded border px-2 py-1 text-xs " + fitClass[row.fits[h.id]]}>{h.label} · {fitLabel[row.fits[h.id]]}</span>)}</div>}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
              {row.url ? <a href={row.url} target="_blank" rel="noreferrer noopener" className="break-all text-amber underline">{row.source}</a> : <span>{row.source}</span>}
              {row.date && <span>{row.date}</span>}
            </div>
          </article>;
        })}
      </div>
    </section>}

    {data.timeline.length > 0 && (expanded || activeTab === "timeline") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Chronology and source events</h3>}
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

    {data.sources.length > 0 && (expanded || activeTab === "sources") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Source integrity audit</h3>}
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

    {supported.length > 0 && (expanded || activeTab === "questions") && <section role="tabpanel" className="mt-4">{expanded && <h3 className="mb-3 text-lg font-medium">Further investigative questions</h3>}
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

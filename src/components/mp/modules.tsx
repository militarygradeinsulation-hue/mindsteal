import type { DossierTrait } from "@/lib/mindprint/dossier";
import { ArrowRight } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Model } from "@/lib/mindprint/model";
import type { Mindprint, SourceType } from "@/lib/mindprint/types";
import { SOURCE_LABEL } from "@/lib/mindprint/adapters";
import { ConfidenceBadge, EvidenceCard, Panel, SignalBar, Spectrum, WhyButton } from "./kit";
import { cn } from "@/lib/utils";

type SignalChartRow = { name: string; value: number };

function SignalChart({ title, description, rows, unit = "score", percent = true }: { title: string; description: string; rows: SignalChartRow[]; unit?: string; percent?: boolean }) {
  const data = rows.filter((r) => Number.isFinite(r.value)).map((r) => ({ ...r, value: Math.max(0, percent ? Math.min(100, r.value) : r.value) }));
  if (!data.length) return null;
  return <figure className="mb-5 min-w-0 rounded-sm border border-line bg-panel-2 p-3 sm:p-4">
    <figcaption><div className="text-sm font-medium">{title}</div><p className="mt-1 text-xs text-fg-muted">{description}</p></figcaption>
    <div className="mt-4 w-full" style={{ height: Math.max(180, data.length * 40 + 40) }} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 14, top: 0, bottom: 4 }} accessibilityLayer>
          <XAxis type="number" domain={percent ? [0, 100] : [0, "auto"]} allowDecimals={false} tick={{ fill: "var(--fg-muted)", fontSize: 10 }} stroke="var(--line)" />
          <YAxis type="category" dataKey="name" width={112} tick={{ fill: "var(--fg-muted)", fontSize: 10 }} tickFormatter={(label: string) => label.length > 19 ? `${label.slice(0, 17)}…` : label} stroke="var(--line)" />
          <Tooltip formatter={(value: number) => [`${value} ${unit}`, title]} contentStyle={{ background: "var(--panel)", border: "1px solid var(--line-strong)", color: "var(--fg)", borderRadius: 4, fontSize: 12 }} cursor={{ fill: "var(--panel-3)" }} />
          <Bar dataKey="value" fill="var(--accent-burnt)" radius={[0, 3, 3, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
    <details className="mt-2 text-xs text-fg-muted"><summary className="cursor-pointer text-amber">View chart data</summary><table className="mt-2 w-full text-left"><caption className="sr-only">{title}</caption><thead><tr><th scope="col" className="py-1">Signal</th><th scope="col" className="py-1 text-right">{unit}</th></tr></thead><tbody>{data.map((r, i) => <tr key={`${r.name}-${i}`} className="border-t border-line"><th scope="row" className="py-1 font-normal">{r.name}</th><td className="py-1 text-right font-mono">{r.value}</td></tr>)}</tbody></table></details>
  </figure>;
}

function ArchitectureInsights({ items }: { items: DossierTrait[] }) {
  if (!items.length) return null;
  return <><SignalChart title="Confidence in scan interpretations" description="Confidence assigned by the scan to each cited interpretation, on a 0–100 scale. This is not a measure of ability." rows={items.map((t) => ({ name: t.label, value: t.confidence }))} />
  <div className="mb-5 grid gap-3 md:grid-cols-2">{items.map((t, i) => (
    <div key={`${t.label}-${i}`} className="min-w-0 rounded-sm border border-amber/30 bg-panel-2 p-4">
      <div className="eyebrow mb-2">Cited scan interpretation</div>
      <div className="flex items-start justify-between gap-2"><span className="font-medium">{t.label}</span><ConfidenceBadge score={t.confidence} compact /></div>
      <p className="mt-2 text-sm text-fg-muted">{t.explanation}</p>
      <ul className="mt-3 space-y-2">{t.evidence.map((e, j) => <li key={j} className="border-l-2 border-amber/40 pl-2 text-xs text-fg-muted">“{e.text}” <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="text-amber underline">View source</a></li>)}</ul>
    </div>
  ))}</div></>;
}

export function CommunicationDNA({ m }: { m: Model }) {
  return (
    <Panel id="communication" eyebrow="01" title="Communication DNA">
      <div className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4">{m.spectrum.filter((s) => s.claim.evidence.length).slice(0, 4).map((s) => <div key={s.key} className="border-l-2 border-amber bg-panel-2 p-3"><div className="eyebrow">{s.key}</div><div className="mt-1 text-sm">{s.position < 45 ? s.left : s.position > 55 ? s.right : "Mixed"}</div><div className="mt-1 font-mono text-xs text-fg-dim">{s.claim.evidence.length} records · {s.claim.confidence.score} confidence</div></div>)}</div>
      <div className="grid gap-6 md:grid-cols-2">{m.spectrum.map((s) => <Spectrum key={s.key} left={s.left} right={s.right} position={s.position} claim={s.claim} />)}</div>
    </Panel>
  );
}

type SignalChartRow = { name: string; value: number };

function SignalChart({ title, description, rows, unit = "score", percent = true }: { title: string; description: string; rows: SignalChartRow[]; unit?: string; percent?: boolean }) {
  const data = rows.filter((r) => Number.isFinite(r.value)).map((r) => ({ ...r, value: Math.max(0, percent ? Math.min(100, r.value) : r.value) }));
  if (!data.length) return null;
  return <figure className="mb-5 min-w-0 rounded-sm border border-line bg-panel-2 p-3 sm:p-4">
    <figcaption><div className="text-sm font-medium">{title}</div><p className="mt-1 text-xs text-fg-muted">{description}</p></figcaption>
    <div className="mt-4 w-full" style={{ height: Math.max(180, data.length * 40 + 40) }} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 14, top: 0, bottom: 4 }} accessibilityLayer>
          <XAxis type="number" domain={percent ? [0, 100] : [0, "auto"]} allowDecimals={false} tick={{ fill: "var(--fg-muted)", fontSize: 10 }} stroke="var(--line)" />
          <YAxis type="category" dataKey="name" width={112} tick={{ fill: "var(--fg-muted)", fontSize: 10 }} tickFormatter={(label: string) => label.length > 19 ? `${label.slice(0, 17)}…` : label} stroke="var(--line)" />
          <Tooltip formatter={(value: number) => [`${value} ${unit}`, title]} contentStyle={{ background: "var(--panel)", border: "1px solid var(--line-strong)", color: "var(--fg)", borderRadius: 4, fontSize: 12 }} cursor={{ fill: "var(--panel-3)" }} />
          <Bar dataKey="value" fill="var(--accent-burnt)" radius={[0, 3, 3, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
    <details className="mt-2 text-xs text-fg-muted"><summary className="cursor-pointer text-amber">View chart data</summary><table className="mt-2 w-full text-left"><caption className="sr-only">{title}</caption><thead><tr><th scope="col" className="py-1">Signal</th><th scope="col" className="py-1 text-right">{unit}</th></tr></thead><tbody>{data.map((r, i) => <tr key={`${r.name}-${i}`} className="border-t border-line"><th scope="row" className="py-1 font-normal">{r.name}</th><td className="py-1 text-right font-mono">{r.value}</td></tr>)}</tbody></table></details>
  </figure>;
}

function ArchitectureInsights({ items }: { items: DossierTrait[] }) {
  if (!items.length) return null;
  return <><SignalChart title="Confidence in scan interpretations" description="Confidence assigned by the scan to each cited interpretation, on a 0–100 scale. This is not a measure of ability." rows={items.map((t) => ({ name: t.label, value: t.confidence }))} />
  <div className="mb-5 grid gap-3 md:grid-cols-2">{items.map((t, i) => (
    <div key={`${t.label}-${i}`} className="min-w-0 rounded-sm border border-amber/30 bg-panel-2 p-4">
      <div className="eyebrow mb-2">Cited scan interpretation</div>
      <div className="flex items-start justify-between gap-2"><span className="font-medium">{t.label}</span><ConfidenceBadge score={t.confidence} compact /></div>
      <p className="mt-2 text-sm text-fg-muted">{t.explanation}</p>
      <ul className="mt-3 space-y-2">{t.evidence.map((e, j) => <li key={j} className="border-l-2 border-amber/40 pl-2 text-xs text-fg-muted">“{e.text}” <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="text-amber underline">View source</a></li>)}</ul>
    </div>
  ))}</div></>;
}

export function ThinkingArchitecture({ m }: { m: Model }) {
  return (
    <Panel id="thinking" eyebrow="02" title="Thinking Architecture" action={<span className="text-[11px] text-fg-dim">Ranked relative signal strength · not a personality diagnosis</span>}>
      <ArchitectureInsights items={m.thinkingInsights} />
      {!m.thinkingInsights.length && !m.thinking.some((t) => t.claim.evidence.length) && <p className="mb-4 text-sm text-fg-muted">No supported thinking patterns yet. Add profile text, posts or an interview using Add evidence, or rescan to retrieve more public sources.</p>}
      <SignalChart title="Thinking signal strength" description="Relative weighted language evidence, normalized to the strongest observed signal (100). Unobserved patterns are omitted." rows={m.thinking.filter((t) => t.claim.evidence.length).map((t) => ({ name: t.label, value: t.strength }))} unit="relative strength" />
      <div className="grid gap-5 md:grid-cols-3">
        {m.thinking.map((t, i) => (
          <div key={t.key} className="rounded-sm border border-line p-3">
            <div className="flex items-center justify-between"><span className="font-mono text-xs text-amber">#{i + 1}</span><ConfidenceBadge score={t.claim.confidence.score} compact /></div>
            <SignalBar label={t.label} value={t.strength} claim={t.claim} />
            <div className="mt-2 eyebrow">Observed indicators</div>
            <ul className="mt-1 space-y-1 text-xs text-fg-muted">
              {t.claim.evidence.slice(0, 2).map((e) => <li key={e.id} className="line-clamp-2">“{e.rawExcerpt}”</li>)}
              {!t.claim.evidence.length && <li>No indicators observed.</li>}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function DecisionArchitecture({ m }: { m: Model }) {
  return (
    <Panel id="decision" eyebrow="03" title="Decision Architecture">
      <ArchitectureInsights items={m.decisionInsights} />
      <SignalChart title="Decision signal confidence" description="Confidence in evidence-backed decision signals, on a 0–100 scale. This does not measure decision quality or speed." rows={m.decisionTraits.filter((d) => d.claim.evidence.length).map((d) => ({ name: d.label, value: d.claim.confidence.score }))} />
      {!m.decisionInsights.length && !m.decisionTraits.some((d) => d.claim.evidence.length) && <p className="mb-4 text-sm text-fg-muted">No supported decision patterns yet. Add an interview or meeting transcript describing how they evaluate options, or rescan for additional sources.</p>}
      <div className="mb-5 grid gap-2 sm:grid-cols-3">{m.decisionTraits.slice(0, 3).map((d) => <div key={d.label} className="border-t-2 border-gold bg-panel-2 p-3"><div className="eyebrow">{d.label}</div><div className="mt-1 text-sm">{d.claim.evidence.length ? d.value : "Not observed"}</div><div className="font-mono text-xs text-fg-dim">{d.claim.evidence.length} records · {d.claim.confidence.score} confidence</div></div>)}</div>
      {m.decisionFlow.length > 2 && <div className="flex flex-wrap items-center gap-2">
        {m.decisionFlow.map((s, i) => (
          <div key={s.step} className="flex items-center gap-2">
            <div className={cn("rounded-sm border px-3 py-2 text-sm", i === 0 || i === m.decisionFlow.length - 1 ? "border-line-strong text-fg-muted" : "border-amber/50 bg-amber/5")}>
              <div>{s.step}</div>
              {s.claim && <div className="mt-1 flex items-center gap-1"><ConfidenceBadge score={s.claim.confidence.score} compact /><WhyButton claim={s.claim} /></div>}
            </div>
            {i < m.decisionFlow.length - 1 && <ArrowRight className="h-4 w-4 text-amber/60" />}
          </div>
        ))}
      </div>}
      {m.decisionFlow.length > 2 && <p className="mt-3 text-xs text-fg-dim">Likely sequence ordered by evidence weight. A hypothesis about emphasis, not a record of actual decisions.</p>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {m.decisionTraits.map((d) => (
          <div key={d.label} className="rounded-sm border border-line p-3">
            <div className="eyebrow">{d.label}</div>
            <div className="mt-1 flex items-center justify-between"><span className="text-lg">{d.value}</span><WhyButton claim={d.claim} /></div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function TrustArchitecture({ m }: { m: Model }) {
  return (
    <Panel id="trust" eyebrow="04" title="Trust Architecture" action={<span className="text-[11px] text-fg-dim">Relative signal strength</span>}>
      <SignalChart title="Trust signal strength" description="Relative weighted evidence for each observed trust signal. 100 marks the strongest signal in this profile." rows={m.trust.filter((t) => t.claim.evidence.length).map((t) => ({ name: t.label, value: t.strength }))} unit="relative strength" />
      <div className="grid gap-4 md:grid-cols-2">{m.trust.map((t) => <SignalBar key={t.key} label={t.label} value={t.strength} claim={t.claim} note={`${t.claim.evidence.length} records`} />)}</div>
    </Panel>
  );
}

export function AttentionMap({ m }: { m: Model }) {
  const max = Math.max(1, ...m.attention.terms.map((t) => t.count));
  return (
    <Panel id="attention" eyebrow="05" title="Attention Map">
      <div className="flex flex-wrap gap-2">
        {m.attention.terms.map((t) => <span key={t.term} className="rounded-sm border border-amber/30 px-2 py-1" style={{ fontSize: `${11 + (t.count / max) * 9}px`, opacity: 0.55 + (t.count / max) * 0.45 }}>{t.term}<span className="ml-1 font-mono text-[10px] text-fg-dim">{t.count}</span></span>)}
        {!m.attention.terms.length && <p className="text-sm text-fg-muted">Not enough content to identify recurring themes.</p>}
      </div>
      <div className="mt-5"><SignalChart title="Evidence by category" description="Number of extracted records in each evidence category. Counts describe source coverage, not personality." rows={m.attention.categories.map((c) => ({ name: c.category, value: c.count }))} unit="records" percent={false} /></div>
      <div className="mt-5 eyebrow">Evidence by category</div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">{m.attention.categories.slice(0, 8).map((c) => <div key={c.category} className="flex justify-between border-b border-line py-1 text-sm"><span className="capitalize">{c.category}</span><span className="font-mono text-fg-dim">{c.count}</span></div>)}</div>
    </Panel>
  );
}

export function LanguageFingerprint({ m }: { m: Model }) {
  const L = m.language;
  const rows: [string, string][] = [
    ["Avg sentence length", `${L.avgSentenceLength} words`], ["Reading complexity", `${L.readingComplexity} (${L.complexityScore})`],
    ["Question frequency", `${L.questionRate}% of sentences`], ["First-person vs team", `${L.firstPersonRate}% / ${L.teamRate}%`],
    ["Numbers / data", `${L.numbersRate}% of sentences`], ["Humor", `${L.humorRate}%`], ["Metaphor", `${L.metaphorRate}%`], ["CTA style", L.ctaStyle],
  ];
  return (
    <Panel id="language" eyebrow="06" title="Language Fingerprint">
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Questions", L.questionRate], ["Team language", L.teamRate], ["Numbers", L.numbersRate], ["First person", L.firstPersonRate]].map(([label, value]) => <div key={label} className="min-w-0"><div className="flex justify-between gap-1 text-xs"><span>{label}</span><span className="font-mono text-amber">{value}%</span></div><div className="mt-2 h-1.5 bg-panel-3"><div className="h-full bg-amber" style={{ width: `${value}%` }} /></div></div>)}</div>
      <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-1.5 text-sm"><span className="text-fg-muted">{k}</span><span className="text-right font-mono text-xs">{v}</span></div>)}</div>
      <div className="mt-4 text-sm"><span className="eyebrow mr-2">Preferred framing</span>{L.framing}</div>
      <div className="mt-3 flex flex-wrap gap-1.5"><span className="eyebrow mr-1 self-center">Recurring phrases</span>{L.phrases.map((p) => <span key={p.phrase} className="rounded-sm bg-panel-3 px-2 py-0.5 font-mono text-[11px]">“{p.phrase}” ×{p.count}</span>)}{!L.phrases.length && <span className="text-xs text-fg-dim">None repeated</span>}</div>
      <div className="mt-4 eyebrow mb-2">Source snippets</div>
      <div className="grid gap-2 md:grid-cols-2">{L.samples.map((e) => <EvidenceCard key={e.id} e={e} />)}</div>
    </Panel>
  );
}

export function PrioritySignals({ m }: { m: Model }) {
  return (
    <Panel id="priorities" eyebrow="07" title="Priority Signals">
      <div className="space-y-3">
        {m.priorities.map((p) => (
          <div key={p.key} className="rounded-sm border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-medium">{p.label}</div><div className="flex items-center gap-2"><ConfidenceBadge score={p.confidence.score} /><WhyButton claim={p} /></div></div>
            <p className="mt-1 text-sm text-fg-muted">Hypothesis: {p.statement}</p>
            <div className="mt-2 grid gap-2 text-xs md:grid-cols-2">
              <div><span className="eyebrow text-signal-ok">Supporting ({p.evidence.length})</span><p className="mt-1 line-clamp-2 text-fg-muted">“{p.evidence[0]?.rawExcerpt}”</p></div>
              <div><span className="eyebrow text-danger">Contradictory ({p.contradicting.length})</span><p className="mt-1 line-clamp-2 text-fg-muted">{p.contradicting[0] ? `“${p.contradicting[0].rawExcerpt}”` : "None observed."}</p></div>
            </div>
          </div>
        ))}
        {!m.priorities.length && <p className="text-sm text-fg-muted">No priority is supported by two or more records yet.</p>}
      </div>
    </Panel>
  );
}

export function FrictionMap({ m }: { m: Model }) {
  return (
    <Panel id="friction" eyebrow="08" title="Friction Map">
      <div className="grid gap-3 md:grid-cols-2">
        {m.friction.map((f) => (
          <div key={f.label} className="rounded-sm border border-danger/25 bg-danger/5 p-4">
            <div className="flex items-center justify-between gap-2"><span className="font-medium">{f.label}</span><div className="flex items-center gap-1"><ConfidenceBadge score={f.claim.confidence.score} compact /><WhyButton claim={f.claim} /></div></div>
            <div className="mt-3 h-1 bg-panel-3"><div className="h-full bg-danger" style={{ width: `${f.claim.confidence.score}%` }} /></div>
            <p className="mt-3 text-sm text-fg-muted">{f.why}</p>
            <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div className="border-l-2 border-danger pl-2"><div className="eyebrow">Avoid</div>{f.example}</div><div className="border-l-2 border-signal-ok pl-2"><div className="eyebrow">Try instead</div>{f.alternative}</div></div>
            <div className="mt-3 font-mono text-[11px] text-fg-dim">{f.claim.evidence.length} supporting records · {f.claim.evidence[0]?.sourceName}</div>
          </div>
        ))}
        {!m.friction.length && <p className="text-sm text-fg-muted">No supported friction pattern yet. Add direct communication samples before making an engagement recommendation.</p>}
      </div>
    </Panel>
  );
}

export function RiskChange({ m }: { m: Model }) {
  return (
    <Panel id="risk" eyebrow="09" title="Risk / Change Signals">
      <div className="mb-4 grid gap-1 sm:grid-cols-5">{m.risk.map((r) => <div key={r.key} className="min-w-0"><div className="mb-1 truncate text-[11px] text-fg-muted" title={r.label}>{r.label}</div><div className="h-2 bg-panel-3"><div className="h-full bg-gold-2" style={{ width: `${r.claim.confidence.score}%` }} /></div></div>)}</div>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {m.risk.map((r) => (
          <div key={r.key} className="rounded-sm border border-line p-3">
            <div className="flex items-center justify-between gap-2"><span className="font-medium">{r.label}</span><ConfidenceBadge score={r.claim.confidence.score} compact /></div>
            <p className="mt-1 text-xs text-fg-muted">{r.claim.evidence.length ? `Observed language: ${r.description.toLowerCase()}.` : "Not observed in available material."}</p>
            {r.claim.evidence[0] ? <p className="mt-3 line-clamp-3 border-l border-amber/50 pl-2 text-xs">“{r.claim.evidence[0].rawExcerpt}”</p> : <p className="mt-3 text-xs text-fg-dim">Add public writing or interview excerpts to assess this signal.</p>}
            <div className="mt-3 flex items-center justify-between gap-2 text-xs"><span className="font-mono text-fg-dim">{r.claim.evidence.length} records {r.claim.evidence[0] ? `· ${r.claim.evidence[0].sourceName}` : ""}</span><WhyButton claim={r.claim} /></div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function LeadershipSignals({ m }: { m: Model }) {
  return (
    <Panel id="leadership" eyebrow="10" title="Leadership / Operating Signals">
      <div className="grid gap-4 md:grid-cols-2">{m.leadership.map((l) => <SignalBar key={l.key} label={l.label} value={l.strength} claim={l.claim} />)}</div>
    </Panel>
  );
}

export function ContradictionEngine({ m }: { m: Model }) {
  return (
    <Panel id="contradictions" eyebrow="11" title="Contradiction Engine">
      {m.contradictions.length ? (
        <div className="space-y-3">
          {m.contradictions.map((c) => (
            <div key={c.stated} className="grid gap-px overflow-hidden rounded-sm border border-line bg-line md:grid-cols-3">
              <div className="bg-panel p-3"><div className="eyebrow">Stated identity</div><p className="mt-1 text-sm">{c.stated}</p></div>
              <div className="bg-panel p-3"><div className="eyebrow">Observed pattern</div><p className="mt-1 text-sm">{c.observed}</p><WhyButton claim={c.claim} /></div>
              <div className="bg-panel p-3"><div className="eyebrow">Possible interpretation</div><p className="mt-1 text-xs text-fg-muted">{c.interpretation}</p></div>
            </div>
          ))}
        </div>
      ) : <p className="text-sm text-fg-muted">No potential tension between stated identity and observed emphasis.</p>}
    </Panel>
  );
}

export function ProofPreferences({ m }: { m: Model }) {
  return (
    <Panel id="proof" eyebrow="12" title="Decision Triggers / Proof Preferences">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {m.proof.map((p) => (
          <div key={p.key} className={cn("rounded-sm border p-3", p.strength > 60 ? "border-amber/50 bg-amber/5" : "border-line")}>
            <div className="flex items-center justify-between text-sm"><span>{p.label}</span><WhyButton claim={p.claim} /></div>
            <div className="mt-2 h-1 rounded-full bg-panel-3"><div className="h-full rounded-full bg-amber" style={{ width: `${p.strength}%` }} /></div>
            <div className="mt-1 font-mono text-[10px] text-fg-dim">{p.claim.evidence.length} records</div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function CoverageMatrix({ m, mp }: { m: Model; mp: Mindprint }) {
  const types = Array.from(new Set(mp.sources.map((s) => s.type))) as SourceType[];
  return (
    <Panel title="Evidence Coverage" eyebrow="Matrix">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr><th className="p-1.5 text-left font-normal text-fg-dim">Category</th>{types.map((t) => <th key={t} className="p-1.5 font-normal text-fg-dim">{SOURCE_LABEL[t]}</th>)}</tr></thead>
          <tbody>{m.coverage.map((c) => (
            <tr key={c.category} className="border-t border-line"><td className="p-1.5 capitalize">{c.category}</td>
              {types.map((t) => { const v = c.bySource[t] ?? 0; return <td key={t} className="p-1 text-center"><span className="inline-block w-8 rounded-sm py-0.5 font-mono" style={{ background: v ? `rgba(255,255,255,${Math.min(0.85, 0.15 + v * 0.14)})` : "transparent", color: v > 3 ? "var(--bg)" : undefined }}>{v || "·"}</span></td>; })}
            </tr>))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function ConfidenceBySource({ m }: { m: Model }) {
  const data = m.confidenceBySource.map((c) => ({ name: SOURCE_LABEL[c.source], confidence: c.confidence, count: c.count }));
  return (
    <Panel title="Confidence by Source" eyebrow="Chart">
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 20 }}>
            <XAxis type="number" domain={[0, 100]} tick={{ fill: "var(--fg-dim)", fontSize: 10 }} stroke="var(--line)" />
            <YAxis type="category" dataKey="name" width={110} tick={{ fill: "var(--fg-muted)", fontSize: 11 }} stroke="var(--line)" />
            <Tooltip contentStyle={{ background: "var(--panel-2)", border: "1px solid var(--line-strong)", color: "var(--fg)", borderRadius: 9, fontSize: 12 }} cursor={{ fill: "rgba(255,255,255,.1)" }} />
            <Bar dataKey="confidence" fill="var(--accent-burnt)" radius={[0, 2, 2, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}


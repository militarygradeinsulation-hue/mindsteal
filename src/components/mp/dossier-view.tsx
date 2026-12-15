import { supportedInference, inferenceEvidence, inferenceEvidenceLabel, type Dossier, type DossierTrait, type Cited, type Inference } from "@/lib/mindprint/dossier";
import { ConfidenceBadge, Panel } from "@/components/mp/kit";
import { ExternalLink, GraduationCap, Briefcase, Building2, Link2, Download } from "lucide-react";
import { readableReportEvidence } from "@/lib/mindprint/report-evidence-display";
import type { Mindprint } from "@/lib/mindprint/types";
import { hypothesisKey, withOutcome, withoutLastOutcome, type Calibration, type OutcomeResult } from "@/lib/mindprint/learning";
import { setState } from "@/lib/mindprint/store";

/** Owner-only learning controls. Shared/public views pass nothing and stay read-only. */
export type LearningProps = { mp: Mindprint; cal: Calibration };
const applyToStored = (id: string, fn: (m: Mindprint) => Mindprint) =>
  setState(s => ({ ...s, mindprints: s.mindprints.map(m => m.id === id ? fn(m) : m) }));

function save(name: string, body: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function toMarkdown(d: Dossier, who: string) {
  const m = d.mindset; const L = (t: string, xs?: string[]) => xs?.length ? `## ${t}\n${xs.map((x) => `- ${x}`).join("\n")}\n` : "";
  return `# Mindset profile: ${who}
> Evidence-based hypotheses from public professional communication. Use this to understand and communicate WITH ${who}. Do not claim to be ${who} or write as them.

${d.summary}

${L("Core beliefs they express", m?.coreBeliefs)}${L("Mental models", m?.mentalModels)}${L("Values (ordered)", m?.valuesHierarchy)}${L("Signature vocabulary", m?.vocabulary)}${L("How they structure communication", m?.communicationRules)}${L("Decision heuristics", m?.decisionHeuristics)}${L("Persuaded by", m?.persuadedBy)}${L("Turned off by", m?.turnedOffBy)}${L("How to engage", d.psychology.howToEngage)}
${d.inferences?.length ? `## Triangulated conclusions\n${d.inferences.flatMap(f => { const supported = supportedInference(f); return supported ? [`- **${inferenceEvidenceLabel(supported)}** [${supported.category}] ${supported.claim} — ${supported.reasoning}\n${supported.supporting.map(c => `  - “${c.text}” — ${c.sourceUrl}`).join("\n")}`] : []; }).join("\n")}` : ""}
${d.mbti ? `\n## Myers-Briggs estimate\n${d.mbti.type} (confidence ${d.mbti.confidence}). ${d.mbti.caveat}\n` : ""}`;
}

function InferenceCard({ f, learn }: { f: Inference; learn?: LearningProps }) {
  const key = hypothesisKey(f);
  const outcomes = learn?.mp.predictionOutcomes?.filter(o => o.key === key) ?? [];
  const hits = outcomes.filter(o => o.result === "confirmed").length;
  const misses = outcomes.filter(o => o.result === "refuted").length;
  const support = inferenceEvidence(f);
  const log = (r: OutcomeResult) => learn && applyToStored(learn.mp.id, m => withOutcome(m, f, r));
  if (!support.passages) return null;
  return (
    <div className="rounded-sm border border-line p-3">
      <div className="flex items-start gap-3">
        <div className="shrink-0 text-center text-amber"><div className="font-mono text-xl">{support.documents}</div><div className="text-[10px]">sources</div></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><span className="eyebrow text-amber">{f.category}</span><span className="rounded-sm border border-line px-1.5 font-mono text-[10px] text-fg-dim">{f.basis}</span>
            {typeof f.individuation === "number" && f.individuation < 40 && <span className="rounded-sm border border-line px-1.5 font-mono text-[10px] text-fg-dim" title="Would also be said of most people in this role">role-typical</span>}
            {hits + misses > 0 && <span className="rounded-sm border border-amber/60 px-1.5 font-mono text-[10px] text-amber">observations · {hits} confirmed · {misses} refuted</span>}</div>
          <p className="mt-1 text-sm font-medium">{f.claim}</p>
          <p className="mt-1 text-xs text-fg-muted">{inferenceEvidenceLabel(f)} · {support.passages} distinct supporting passages</p>
          {learn && <div className="no-print mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-fg-dim">Observed directly?</span>
            <button type="button" className="rounded-sm border border-line px-2 py-0.5 hover:border-amber" onClick={() => log("confirmed")}>Yes</button>
            <button type="button" className="rounded-sm border border-line px-2 py-0.5 hover:border-amber" onClick={() => log("refuted")}>No</button>
            <button type="button" className="rounded-sm border border-line px-2 py-0.5 hover:border-amber" onClick={() => log("unclear")}>Unclear</button>
            {!!outcomes.length && <button type="button" className="px-1 text-fg-dim underline" onClick={() => applyToStored(learn.mp.id, m => withoutLastOutcome(m, key))}>Undo</button>}
          </div>}
        </div>
      </div>
      <details open className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs text-fg-muted hover:text-amber">Why this conclusion</summary>
        <p className="mt-2 text-fg-muted">{f.reasoning}</p>
        {!!f.chain.length && <ol className="mt-2 space-y-1 font-mono text-[11px] text-fg-dim">{f.chain.map((c, i) => <li key={i}>{i + 1}. {c}</li>)}</ol>}
        <div className="mt-2 eyebrow text-signal-ok">Supporting</div><Quotes ev={f.supporting} />
        {!!f.contradicting.length && <><div className="mt-2 eyebrow text-danger">Contradicting</div><Quotes ev={f.contradicting} /></>}
        {f.wouldChangeIf && <p className="mt-2 text-xs text-fg-dim">Would change if: {f.wouldChangeIf}</p>}
      </details>
    </div>
  );
}

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

function Quotes({ ev }: { ev: Cited[] }) {
  if (!ev.length) return null;
  return (
    <ul className="mt-2 space-y-1.5">
      {ev.map((e, i) => (
        <li key={i} className="border-l-2 border-amber/40 pl-2 text-xs text-fg-muted">
          <span className="ms-report-evidence-text">“{readableReportEvidence(e.text)}”</span> <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-fg-dim hover:text-amber">— {host(e.sourceUrl)}</a>
        </li>
      ))}
    </ul>
  );
}

function Traits({ title, items }: { title: string; items: DossierTrait[] }) {
  items = items.filter(t => t.evidence?.length > 0);
  if (!items.length) return null;
  return (
    <div>
      <div className="eyebrow mb-2 text-amber">{title}</div>
      <div className="space-y-3">
        {items.map((t) => (
          <div key={t.label} className="rounded-sm border border-line p-3">
            <div className="flex items-start justify-between gap-2"><span className="text-sm font-medium">{t.label}</span><ConfidenceBadge score={t.confidence} compact /></div>
            <p className="mt-1 text-sm text-fg-muted">{t.explanation}</p>
            <Quotes ev={t.evidence} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Src({ url }: { url: string }) {
  return url ? <a href={url} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-fg-dim hover:text-amber">{host(url)}</a> : null;
}

export function DossierView({ d, name = "subject", learn }: { d: Dossier; name?: string; learn?: LearningProps }) {
  const inferences = (d.inferences ?? []).flatMap(f => { const supported = supportedInference(f); return supported ? [supported] : []; }).sort((a, b) => inferenceEvidence(b).documents - inferenceEvidence(a).documents || b.supporting.length - a.supporting.length);
  const p = d.psychology; const m = d.mindset; const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <div className="space-y-6">
      {!!(d.summary || d.location || d.topics.length) && <Panel eyebrow="Investigator's read" title="Documented background">
        <p className="text-[15px] leading-relaxed">{d.summary}</p>
        <div className="mt-3 font-mono text-[11px] text-fg-dim">{d.location && <>{d.location} · </>}{d.searchedPages} public pages examined · {d.generatedAt.slice(0, 10)}</div>
        {!!d.topics.length && <div className="mt-3 flex flex-wrap gap-1.5">{d.topics.map((t) => <span key={t} className="rounded-sm border border-line px-2 py-0.5 text-xs text-fg-muted">{t}</span>)}</div>}
      </Panel>}

      {!!(p.overview || p.motivators.length || p.workingStyle.length || p.decisionStyle.length || p.pressurePoints.length || p.howToEngage.length) && <Panel eyebrow="Operating profile · Cited" title="How they think and operate">
        {p.overview && <p className="mb-5 text-[15px] leading-relaxed">{p.overview}</p>}
        <div className="grid gap-6 xl:grid-cols-2">
          <Traits title="Motivators" items={p.motivators} />
          <Traits title="Working style" items={p.workingStyle} />
          <Traits title="Decision style" items={p.decisionStyle} />
          <Traits title="Pressure points" items={p.pressurePoints} />
        </div>
        {!!p.howToEngage.length && <div className="mt-6"><div className="eyebrow mb-2 text-amber">How to engage them</div><ul className="list-disc space-y-1 pl-5 text-sm">{p.howToEngage.map((h) => <li key={h}>{h}</li>)}</ul></div>}
      </Panel>}

      {!!inferences.length && (
        <Panel eyebrow="Triangulated hypotheses" title="Evidence-backed conclusions" action={<span className="text-[11px] text-fg-dim">{"Each conclusion shows its supporting documents and original passages."}</span>}>
          <div className="grid gap-3 xl:grid-cols-2">{inferences.map((f) => <InferenceCard key={f.claim} f={f} learn={learn} />)}</div>
        </Panel>
      )}

      {m && (
        <Panel eyebrow="Portable mindset profile" title="How they appear to think" action={<div className="no-print flex gap-2">
          <button className="inline-flex items-center gap-1 rounded-sm border border-line px-2 py-1 text-xs hover:border-amber" onClick={() => save(`${slug}-mindset.md`, toMarkdown(d, name), "text/markdown")}><Download className="h-3 w-3" />Markdown</button>
          <button className="inline-flex items-center gap-1 rounded-sm border border-line px-2 py-1 text-xs hover:border-amber" onClick={() => save(`${slug}-mindset.json`, JSON.stringify({ subject: name, usage: "Understand and communicate with this person. Do not impersonate them.", generatedAt: d.generatedAt, summary: d.summary, mindset: m, inferences: inferences.map(({ probability, ...f }) => ({ ...f, support: inferenceEvidence(f) })), mbti: d.mbti, psychology: d.psychology, sources: d.sources }, null, 2), "application/json")}><Download className="h-3 w-3" />JSON</button>
        </div>}>
          <div className="grid gap-5 md:grid-cols-2">
            {([["Core beliefs", m.coreBeliefs], ["Mental models", m.mentalModels], ["Values, in order", m.valuesHierarchy], ["Signature vocabulary", m.vocabulary], ["Communication rules", m.communicationRules], ["Decision heuristics", m.decisionHeuristics], ["Persuaded by", m.persuadedBy], ["Turned off by", m.turnedOffBy]] as const).filter(([, xs]) => xs.length).map(([t, xs]) => (
              <div key={t}><div className="eyebrow mb-1 text-amber">{t}</div><ul className="list-disc space-y-0.5 pl-5 text-sm text-fg-muted">{xs.map((x) => <li key={x}>{x}</li>)}</ul></div>
            ))}
          </div>
          <p className="mt-4 text-xs text-fg-dim">For understanding and communicating with this person in your own systems. Not for writing as them.</p>
        </Panel>
      )}

      {d.mbti && (
        <Panel eyebrow="Myers-Briggs estimate · Hypothesis" title={<span className="flex items-center gap-3"><span className="font-mono text-3xl tracking-[0.2em] text-amber">{d.mbti.type}</span><ConfidenceBadge score={d.mbti.confidence} /></span>}>
          <div className="grid gap-3 md:grid-cols-2">
            {d.mbti.letters.map((l) => {
              const [a, b] = l.axis.split("/");
              const towardA = l.letter === a;
              const pos = towardA ? 100 - l.lean : l.lean;
              return (
                <div key={l.axis} className="rounded-sm border border-line p-3">
                  <div className="flex items-center justify-between"><span className="font-mono text-2xl text-amber">{l.letter}</span><ConfidenceBadge score={l.confidence} compact /></div>
                  <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-fg-dim">
                    <span>{a}</span><div className="relative h-1.5 flex-1 rounded-full bg-line"><span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber" style={{ left: `${pos}%` }} /></div><span>{b}</span>
                  </div>
                  <p className="mt-2 text-sm text-fg-muted">{l.explanation}</p>
                  <Quotes ev={l.evidence} />
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-fg-dim">{d.mbti.caveat}</p>
        </Panel>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {d.education.length > 0 && <Panel eyebrow="Background" title="Education">
          {d.education.length ? <ul className="space-y-2">{d.education.map((e, i) => <li key={i} className="flex gap-3 text-sm"><GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-amber" /><div><div>{e.school}</div><div className="text-xs text-fg-muted">{[e.detail, e.years].filter(Boolean).join(" · ")} <Src url={e.sourceUrl} /></div></div></li>)}</ul> : null}
        </Panel>}
        {d.career.length > 0 && <Panel eyebrow="Background" title="Career">
          {d.career.length ? <ul className="space-y-2">{d.career.map((c, i) => <li key={i} className="flex gap-3 text-sm"><Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-amber" /><div><div>{c.title}{c.title && c.organization ? " · " : ""}{c.organization}</div><div className="text-xs text-fg-muted">{c.years} <Src url={c.sourceUrl} /></div></div></li>)}</ul> : null}
        </Panel>}
        {d.businesses.length > 0 && <Panel eyebrow="Ventures" title="Businesses & affiliations">
          {d.businesses.length ? <ul className="space-y-3">{d.businesses.map((b, i) => <li key={i} className="flex gap-3 text-sm"><Building2 className="mt-0.5 h-4 w-4 shrink-0 text-amber" /><div><div>{b.url ? <a href={b.url} target="_blank" rel="noreferrer" className="hover:text-amber">{b.name}</a> : b.name} <span className="text-xs text-fg-dim">· {b.relationship}</span></div><div className="text-xs text-fg-muted">{b.description} <Src url={b.sourceUrl} /></div></div></li>)}</ul> : null}
        </Panel>}
        {d.links.length > 0 && <Panel eyebrow="Footprint" title="Links & social profiles">
          <ul className="space-y-2">{d.links.map((l) => <li key={l.url} className="flex items-center gap-3 text-sm"><Link2 className="h-4 w-4 shrink-0 text-amber" /><span className="w-24 shrink-0 text-fg-muted">{l.platform}</span><a href={l.url} target="_blank" rel="noreferrer" className="w-0 min-w-0 flex-1 truncate hover:text-amber">{l.url.replace(/^https?:\/\/(www\.)?/, "")}</a><ExternalLink className="h-3 w-3 shrink-0 text-fg-dim" /></li>)}</ul>
        </Panel>}
      </div>

      {d.sources.length > 0 && <Panel eyebrow="Appendix" title={`Public sources (${d.sources.length})`}>
        <ul className="grid gap-1 md:grid-cols-2">{d.sources.map((s) => <li key={s.url} className="flex min-w-0 text-xs"><a href={s.url} target="_blank" rel="noreferrer" className="w-0 min-w-0 flex-1 truncate text-fg-muted hover:text-amber">{s.title}</a><span className="shrink-0 text-fg-dim">&nbsp;· {host(s.url)}</span></li>)}</ul>
      </Panel>}
    </div>
  );
}

import type { Dossier, DossierTrait, Cited } from "@/lib/mindprint/dossier";
import { ConfidenceBadge, Panel } from "@/components/mp/kit";
import { ExternalLink, GraduationCap, Briefcase, Building2, Link2 } from "lucide-react";

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

function Quotes({ ev }: { ev: Cited[] }) {
  if (!ev.length) return <p className="mt-1 text-[11px] text-fg-dim">No verbatim quote survived verification — treat as weak.</p>;
  return (
    <ul className="mt-2 space-y-1.5">
      {ev.map((e, i) => (
        <li key={i} className="border-l-2 border-amber/40 pl-2 text-xs text-fg-muted">
          "{e.text}" <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-fg-dim hover:text-amber">— {host(e.sourceUrl)}</a>
        </li>
      ))}
    </ul>
  );
}

function Traits({ title, items }: { title: string; items: DossierTrait[] }) {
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

export function DossierView({ d }: { d: Dossier }) {
  const p = d.psychology;
  return (
    <div className="space-y-6">
      <Panel eyebrow="Investigator's read" title="Who this person appears to be">
        <p className="text-[15px] leading-relaxed">{d.summary || "Not enough public information for a summary."}</p>
        <div className="mt-3 font-mono text-[11px] text-fg-dim">{d.location && <>{d.location} · </>}{d.searchedPages} public pages examined · {d.generatedAt.slice(0, 10)}</div>
        {!!d.topics.length && <div className="mt-3 flex flex-wrap gap-1.5">{d.topics.map((t) => <span key={t} className="rounded-sm border border-line px-2 py-0.5 text-xs text-fg-muted">{t}</span>)}</div>}
      </Panel>

      {d.mbti && (
        <Panel eyebrow="Myers-Briggs estimate · Hypothesis" title={<span className="flex items-center gap-3"><span className="font-mono text-3xl tracking-[0.2em] text-amber">{d.mbti.type}</span><ConfidenceBadge score={d.mbti.confidence} /></span> as unknown as string}>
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
        <Panel eyebrow="Background" title="Education">
          {d.education.length ? <ul className="space-y-2">{d.education.map((e, i) => <li key={i} className="flex gap-3 text-sm"><GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-amber" /><div><div>{e.school}</div><div className="text-xs text-fg-muted">{[e.detail, e.years].filter(Boolean).join(" · ")} <Src url={e.sourceUrl} /></div></div></li>)}</ul> : <p className="text-sm text-fg-dim">No schools found in public sources.</p>}
        </Panel>
        <Panel eyebrow="Background" title="Career">
          {d.career.length ? <ul className="space-y-2">{d.career.map((c, i) => <li key={i} className="flex gap-3 text-sm"><Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-amber" /><div><div>{c.title}{c.title && c.organization ? " · " : ""}{c.organization}</div><div className="text-xs text-fg-muted">{c.years} <Src url={c.sourceUrl} /></div></div></li>)}</ul> : <p className="text-sm text-fg-dim">No roles found.</p>}
        </Panel>
        <Panel eyebrow="Ventures" title="Businesses & affiliations">
          {d.businesses.length ? <ul className="space-y-3">{d.businesses.map((b, i) => <li key={i} className="flex gap-3 text-sm"><Building2 className="mt-0.5 h-4 w-4 shrink-0 text-amber" /><div><div>{b.url ? <a href={b.url} target="_blank" rel="noreferrer" className="hover:text-amber">{b.name}</a> : b.name} <span className="text-xs text-fg-dim">· {b.relationship}</span></div><div className="text-xs text-fg-muted">{b.description} <Src url={b.sourceUrl} /></div></div></li>)}</ul> : <p className="text-sm text-fg-dim">No businesses found.</p>}
        </Panel>
        <Panel eyebrow="Footprint" title="Links & social profiles">
          <ul className="space-y-2">{d.links.map((l) => <li key={l.url} className="flex items-center gap-3 text-sm"><Link2 className="h-4 w-4 shrink-0 text-amber" /><span className="w-24 shrink-0 text-fg-muted">{l.platform}</span><a href={l.url} target="_blank" rel="noreferrer" className="truncate hover:text-amber">{l.url.replace(/^https?:\/\/(www\.)?/, "")}</a><ExternalLink className="h-3 w-3 shrink-0 text-fg-dim" /></li>)}</ul>
        </Panel>
      </div>

      <Panel eyebrow="Professional psychology · Evidence-backed hypotheses" title="How they appear to think and operate">
        {p.overview && <p className="mb-5 text-[15px] leading-relaxed">{p.overview}</p>}
        <div className="grid gap-6 xl:grid-cols-2">
          <Traits title="Motivators" items={p.motivators} />
          <Traits title="Working style" items={p.workingStyle} />
          <Traits title="Decision style" items={p.decisionStyle} />
          <Traits title="Pressure points" items={p.pressurePoints} />
        </div>
        {!!p.howToEngage.length && <div className="mt-6"><div className="eyebrow mb-2 text-amber">How to engage them</div><ul className="list-disc space-y-1 pl-5 text-sm">{p.howToEngage.map((h) => <li key={h}>{h}</li>)}</ul></div>}
      </Panel>

      <Panel eyebrow="Appendix" title={`Public sources (${d.sources.length})`}>
        <ul className="grid gap-1 md:grid-cols-2">{d.sources.map((s) => <li key={s.url} className="truncate text-xs"><a href={s.url} target="_blank" rel="noreferrer" className="text-fg-muted hover:text-amber">{s.title}</a> <span className="text-fg-dim">· {host(s.url)}</span></li>)}</ul>
      </Panel>
    </div>
  );
}

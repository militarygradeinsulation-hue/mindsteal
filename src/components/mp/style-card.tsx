import { useMemo } from "react";
import { DISC_INFO, styleProfile, type Lean } from "@/lib/mindprint/style-profile";
import type { Mindprint } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";

/** Communication style card: DISC colour, preference leanings and how to talk to them, each with the quotes behind it. */
export function StyleCard({ mp }: { mp: Mindprint }) {
  const p = useMemo(() => styleProfile(mp), [mp]);
  if (!p) return <section className="mb-5 rounded-lg border border-line bg-panel p-4">
    <div className="eyebrow">Communication style</div>
    <p className="mt-1 text-sm text-fg-muted">Not enough of their own words yet. The style read needs about 150 words across at least 3 quotes from sources in their own voice (posts, interviews, talks). Run Auto Research to add more.</p>
  </section>;
  const d = DISC_INFO[p.disc.primary], s = p.disc.secondary ? DISC_INFO[p.disc.secondary] : null;
  const big: [string, number][] = [["Openness", p.bigFour.openness], ["Conscientiousness", p.bigFour.conscientiousness], ["Extraversion", p.bigFour.extraversion], ["Agreeableness", p.bigFour.agreeableness]];
  return <section className="mb-5 rounded-lg border border-line bg-panel p-4" aria-label="Communication style">
    <div className="flex flex-wrap items-center gap-3">
      <span className="grid size-12 shrink-0 place-items-center rounded-full text-lg font-bold text-black" style={{ background: s ? `linear-gradient(135deg, ${d.hex} 55%, ${s.hex} 55%)` : d.hex }} aria-hidden>{p.disc.primary}</span>
      <div className="min-w-0 flex-1">
        <div className="eyebrow">Communication style · {p.confidence} confidence</div>
        <h3 className="text-base font-semibold">{d.color} · {d.name}{s && <span className="font-normal text-fg-muted"> with {s.color} · {s.name}</span>}</h3>
        <p className="text-sm text-fg-muted">{d.short}. Type leaning <span className="font-mono text-fg">{p.type}</span>{p.type.includes("x") && <span className="text-fg-dim"> (x = balanced)</span>}.</p>
      </div>
    </div>

    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <div>
        <div className="eyebrow mb-1">How to talk to them</div>
        <ul className="space-y-1 text-sm">{p.howToTalk.map(t => <li key={t} className="flex gap-2"><span className="text-green-400" aria-hidden>✓</span><span>{t}</span></li>)}</ul>
        <div className="eyebrow mb-1 mt-3">Avoid</div>
        <ul className="space-y-1 text-sm">{p.avoid.map(t => <li key={t} className="flex gap-2"><span className="text-red-400" aria-hidden>✕</span><span>{t}</span></li>)}</ul>
      </div>
      <div className="space-y-2">
        <div className="eyebrow">Preference leanings</div>
        {([p.leans.EI, p.leans.SN, p.leans.TF, p.leans.JP] as Lean[]).map(l => <LeanRow key={l.left} l={l} />)}
        <div className="eyebrow pt-2">Trait leanings (Big Five)</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {big.map(([k, v]) => <div key={k} className="text-xs"><div className="flex justify-between text-fg-muted"><span>{k}</span><span className="font-mono">{v > 0 ? "higher" : v < 0 ? "lower" : "mid"}</span></div>
            <div className="relative mt-0.5 h-1 bg-line"><span className="absolute top-0 h-1 bg-amber" style={{ left: v < 0 ? 50 + v / 2 + "%" : "50%", width: Math.abs(v) / 2 + "%" }} /></div></div>)}
        </div>
      </div>
    </div>
    <p className="mt-4 text-xs leading-5 text-fg-dim">Estimate from {p.words} words in {p.quotes} quotes from sources in their own voice, counted against the written and spoken markers for each style. It is a guide to how to talk to them, not a personality assessment. Emotional stability, Enneagram fears and honesty are not read from public text.</p>
  </section>;
}

function LeanRow({ l }: { l: Lean }) {
  const pos = 50 + l.score / 2;
  return <details className="group text-xs">
    <summary className="cursor-pointer list-none">
      <div className="flex justify-between"><span className={cn(l.score < -14 ? "font-semibold text-fg" : "text-fg-muted")}>{l.left}</span>
        <span className="font-mono text-fg-dim">{l.label}</span>
        <span className={cn(l.score > 14 ? "font-semibold text-fg" : "text-fg-muted")}>{l.right}</span></div>
      <div className="relative mt-1 h-1.5 bg-line"><span className="absolute left-1/2 top-0 h-1.5 w-px bg-fg-dim" /><span className="absolute -top-0.5 size-2.5 -translate-x-1/2 rounded-full bg-amber" style={{ left: pos + "%" }} /></div>
    </summary>
    {l.evidence.length ? <ul className="mt-2 space-y-1 border-l border-line pl-2">
      {l.evidence.map((e, i) => <li key={i} className="text-fg-muted">“{e.text}” {e.url ? <a href={e.url} target="_blank" rel="noreferrer" className="text-amber underline">{e.host}</a> : <span>{e.host}</span>}</li>)}
    </ul> : <p className="mt-2 text-fg-dim">Balanced: no strong lean either way in their words.</p>}
  </details>;
}

import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ExternalLink, RefreshCw, Search, X } from "lucide-react";
import type { BankQuote, Coverage, NextStep, OmniScreenId, ScreenCoverage } from "@/lib/mindprint/omni-coverage";
import { matchQuotes, sentenceLength } from "@/lib/mindprint/omni-coverage";
import { lineTerms, withInteraction, withInteractionResult, TOOL_LABEL } from "@/lib/mindprint/interaction-log";
import { updateProfile } from "@/components/mp/interaction-ledger";
import type { InteractionResult, Mindprint } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";
import { ovButton } from "./instrument";
import { displayText } from "@/lib/mindprint/omni-tiles";

export const SCREEN_NAME: Record<OmniScreenId, string> = { proof: "Proof", lock: "Lock", brain: "Brain", rehearse: "Rehearse", arc: "Arc", print: "Print", lab: "Lab", voice: "Voice", tide: "Tide", mirror: "Mirror" };

/** have / need meter from real counts. */
export function Meter({ label, have, need, tone, size }: { label: string; have: number; need: number; tone?: "amber" | "cyan"; size?: "lg" }) {
  const ok = have >= need, w = need > 0 ? Math.min(100, Math.round((have / need) * 100)) : 100;
  return <div className="min-w-0">
    <div className={cn("ov-mono flex items-baseline justify-between gap-2 uppercase tracking-[.16em]", size === "lg" ? "text-[11px]" : "text-[9px]")}>
      <span className="truncate text-[var(--ov-dim)]">{label}</span>
      <span className={cn("tabular-nums", ok ? "text-[var(--ov-cyan)]" : "text-[var(--ov-amber)]")}>{have}<span className="text-[var(--ov-dim)]"> / {need}</span></span>
    </div>
    <div className="ov-meter mt-1" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={need} aria-valuenow={Math.min(have, need)}>
      <i style={{ width: w + "%", background: (tone ?? (ok ? "cyan" : "amber")) === "amber" ? "var(--ov-amber)" : undefined }} />
    </div>
  </div>;
}

type Actions = { onRebuild: () => void; rebuilding: boolean; go: (s: OmniScreenId) => void };

export function StepButtons({ id, steps, a }: { id: string; steps: NextStep[]; a: Actions }) {
  return <>{steps.map(s => s === "rebuild" ? <button key={s} type="button" disabled={a.rebuilding} onClick={a.onRebuild} className={cn(ovButton, "border-[var(--ov-amber)]/60 text-[var(--ov-amber)]")}>
      <RefreshCw size={12} className={cn(a.rebuilding && "motion-safe:animate-spin")} /> {a.rebuilding ? "Rebuilding…" : "Rebuild analysis from saved text"}</button>
    : s === "research" ? <Link key={s} to="/scan" search={{ existing: id }} className={ovButton}><Search size={12} /> Add sources · Auto Research</Link>
    : s === "trail" ? <Link key={s} to="/mindprints/$id" params={{ id }} search={{ view: "trail" }} className={ovButton}>Date records in Life Trail</Link>
    : s === "loop" ? <button key={s} type="button" onClick={() => document.getElementById("ov-loop")?.scrollIntoView({ behavior: "smooth", block: "start" })} className={ovButton}>Review learning loop</button>
    : null)}</>;
}

/** Profile-wide coverage strip: every figure is a count of saved records. */
export function CoverageStrip({ c }: { c: Coverage }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
    <Meter label="Sources tied to identity" have={c.sources.bound} need={Math.max(1, c.sources.saved)} />
    <Meter label="Own-voice sources" have={c.sources.ownVoice} need={Math.max(1, c.sources.bound)} />
    <Meter label="Verbatim quotes" have={c.quotes.total} need={Math.max(1, c.quotes.total)} />
    <Meter label="Cited / drafted hypotheses" have={c.hypotheses.cited} need={Math.max(1, c.hypotheses.drafted, c.hypotheses.cited)} />
    <Meter label="Dated quotes" have={c.quotes.dated} need={Math.max(1, c.quotes.total)} />
    <Meter label="Loop results logged" have={c.loop.landed + c.loop.missed} need={Math.max(1, c.loop.total)} tone="amber" />
  </div>;
}

function Panel({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return <section id={id} className="ov-frame scroll-mt-4 border border-[var(--ov-line)] bg-[var(--ov-panel)] p-3">
    <h3 className="ov-mono mb-2 text-[10px] uppercase tracking-[.2em] text-[var(--ov-cyan)]">{title}</h3>{children}
  </section>;
}
function QuoteCard({ q, shared }: { q: BankQuote; shared?: string[] }) {
  const S = new Set(shared ?? []);
  const text = displayText(q.text); // display only; matching keeps the stored text
  const words = text.split(/(\s+)/);
  return <figure className="border-l border-[var(--ov-line-strong)] pl-2.5">
    <blockquote className="text-[13px] leading-snug text-[var(--ov-text)]">“{S.size ? words.map((w, i) => S.has(w.toLowerCase().replace(/[^a-z0-9$%]/g, "")) ? <mark key={i} className="bg-[var(--ov-cyan)]/20 text-white">{w}</mark> : w) : text}”</blockquote>
    <figcaption className="ov-mono mt-1 flex items-center gap-2 text-[9px] uppercase tracking-wider text-[var(--ov-dim)]">
      {q.url ? <a href={q.url} target="_blank" rel="noreferrer noopener" className="flex w-0 min-w-0 flex-1 items-center gap-1 text-[var(--ov-cyan)] hover:underline"><span className="truncate">{q.host} · {displayText(q.name)}</span><ExternalLink size={9} className="shrink-0" /></a>
        : <span className="w-0 min-w-0 flex-1 truncate">{displayText(q.name)}</span>}
      {q.voice && <span className="text-[var(--ov-amber)]">own voice</span>}{q.year && <span>{q.year}</span>}
    </figcaption>
  </figure>;
}

/** Filter, search and compare their verbatim quotes. */
export function QuoteExplorer({ bank }: { bank: BankQuote[] }) {
  const [src, setSrc] = useState("all");
  const [voice, setVoice] = useState(false);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<string[]>([]);
  const sources = useMemo(() => [...new Map(bank.map(b => [b.sourceId, b.host + " · " + b.name])).entries()], [bank]);
  const shown = bank.filter(b => (src === "all" || b.sourceId === src) && (!voice || b.voice) && (!q.trim() || displayText(b.text).toLowerCase().includes(q.trim().toLowerCase())));
  const pair = pick.map(id => bank.find(b => b.id === id)).filter((b): b is BankQuote => !!b);
  const shared = pair.length === 2 ? lineTerms(pair[0].text).filter(w => new Set(lineTerms(pair[1].text)).has(w)) : [];
  if (!bank.length) return <p className="text-sm text-[var(--ov-dim)]">No verbatim quotes are saved from sources tied to this person yet.</p>;
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <select value={src} onChange={e => setSrc(e.target.value)} aria-label="Source" className="ov-mono min-h-8 max-w-[16rem] border border-[var(--ov-line-strong)] bg-[var(--ov-bg)] px-2 text-[11px] text-white">
        <option value="all">All sources ({sources.length})</option>{sources.map(([id, n]) => <option key={id} value={id}>{n.slice(0, 60)}</option>)}
      </select>
      <label className="ov-mono flex min-h-8 items-center gap-1.5 text-[10px] uppercase tracking-wider text-[var(--ov-dim)]"><input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} className="accent-[#36dcff]" /> Own voice only</label>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search quotes" aria-label="Search quotes" className="min-h-8 flex-1 border border-[var(--ov-line)] bg-[var(--ov-bg)] px-2 text-sm text-white outline-none placeholder:text-[var(--ov-dim)] focus:border-[var(--ov-cyan)] sm:max-w-xs" />
      <span className="ov-mono text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">{shown.length} shown · pick 2 to compare</span>
    </div>
    {pair.length === 2 && <div className="border border-[var(--ov-cyan)]/50 p-2.5">
      <div className="ov-mono mb-2 flex items-center gap-2 text-[10px] uppercase tracking-wider text-[var(--ov-cyan)]">Compare · {shared.length} shared key word{shared.length === 1 ? "" : "s"}{shared.length ? ": " + shared.slice(0, 8).join(", ") : ""}
        <button type="button" onClick={() => setPick([])} aria-label="Clear comparison" className="ml-auto text-[var(--ov-dim)] hover:text-white"><X size={12} /></button></div>
      <div className="grid gap-3 md:grid-cols-2">{pair.map(b => <QuoteCard key={b.id} q={b} shared={shared} />)}</div>
    </div>}
    <ul className="max-h-[22rem] space-y-2 overflow-auto pr-1">
      {shown.slice(0, 60).map(b => <li key={b.id} className={cn("flex gap-2 border border-transparent p-1.5", pick.includes(b.id) && "border-[var(--ov-cyan)]/50 bg-[var(--ov-cyan)]/5")}>
        <input type="checkbox" checked={pick.includes(b.id)} aria-label="Select quote to compare" onChange={() => setPick(p => p.includes(b.id) ? p.filter(x => x !== b.id) : [...p, b.id].slice(-2))} className="mt-1 accent-[#36dcff]" />
        <div className="min-w-0 flex-1"><QuoteCard q={b} /></div>
      </li>)}
    </ul>
  </div>;
}

/** Test a line against their verbatim quotes (shared words only) and log it in the learning loop. */
function LineCheck({ mp, bank, tool }: { mp: Mindprint; bank: BankQuote[]; tool: "voice" | "mirror" }) {
  const [text, setText] = useState("");
  const [logged, setLogged] = useState(false);
  const own = bank.filter(b => b.voice), pool = own.length ? own : bank;
  const hits = useMemo(() => matchQuotes(text, pool), [text, pool]);
  const theirLen = useMemo(() => sentenceLength(pool.map(b => b.text).join(" ")), [pool]);
  const mine = sentenceLength(text);
  const draft = tool === "mirror";
  return <div className="space-y-2">
    <textarea value={text} onChange={e => { setText(e.target.value); setLogged(false); }} rows={draft ? 5 : 2} maxLength={draft ? 4000 : 600}
      placeholder={draft ? "Paste a draft message to compare with how they write" : "Type a line you plan to say"} aria-label={draft ? "Draft" : "Line to test"}
      className="w-full resize-y border border-[var(--ov-line-strong)] bg-[var(--ov-bg)] px-2.5 py-2 text-sm text-white outline-none focus:border-[var(--ov-cyan)]" />
    {text.trim().length > 5 && <>
      <div className="ov-mono flex flex-wrap gap-x-4 gap-y-1 text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">
        <span>Shares words with <b className="text-[var(--ov-cyan)]">{hits.length}</b> of {pool.length} {own.length ? "own-voice" : "saved"} quotes</span>
        {draft && theirLen > 0 && <span>Sentence length · yours <b className="text-white">{mine}</b> · theirs <b className="text-[var(--ov-cyan)]">{theirLen}</b> words</span>}
      </div>
      {draft && theirLen > 0 && mine > 0 && Math.abs(mine - theirLen) >= 6 && <p className="text-[12px] text-[var(--ov-amber)]">Your sentences run {mine > theirLen ? "longer" : "shorter"} than theirs by {Math.abs(mine - theirLen)} words on average (measured from {pool.length} saved quotes).</p>}
      {hits.length ? <ul className="space-y-2">{hits.map(h => <li key={h.q.id}><QuoteCard q={h.q} shared={h.shared} /></li>)}</ul>
        : <p className="text-[12px] text-[var(--ov-dim)]">None of their saved quotes uses these words. That is a word count, not a prediction of how it lands.</p>}
      {!mp.demo && <button type="button" disabled={logged} className={ovButton} onClick={() => { updateProfile(mp.id, m => withInteraction(m, { tool, kind: "tried", text })); setLogged(true); }}>
        {logged ? "Logged in learning loop" : "Log as tried"}</button>}
    </>}
  </div>;
}

/** Review and resolve learning-loop entries for this person. */
export function LoopReview({ mp }: { mp: Mindprint }) {
  const [open, setOpen] = useState(true);
  const list = [...(mp.interactions ?? [])].reverse().filter(i => i.kind !== "outcome");
  const shown = open ? list.filter(i => !i.result) : list;
  const mark = (id: string, r: InteractionResult) => updateProfile(mp.id, m => withInteractionResult(m, id, r));
  return <div className="space-y-2">
    <div className="flex items-center gap-2">
      <div role="radiogroup" aria-label="Entries" className="flex border border-[var(--ov-line-strong)]">
        {([[true, "Unresolved"], [false, "All"]] as const).map(([v, l]) => <button key={l} type="button" role="radio" aria-checked={open === v} onClick={() => setOpen(v)}
          className={cn("ov-mono min-h-8 px-2.5 text-[10px] uppercase tracking-wider", open === v ? "bg-[var(--ov-cyan)] text-black" : "text-[var(--ov-dim)] hover:text-white")}>{l}</button>)}
      </div>
      <span className="ov-mono text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">{list.filter(i => !i.result).length} unresolved · {list.length} total</span>
    </div>
    {!shown.length ? <p className="text-sm text-[var(--ov-dim)]">{list.length ? "Every logged line has a result." : "Nothing logged yet. Lines you test in Voice, Mirror, Rehearse or the chat dock land here, and so do lines you log below."}</p>
      : <ul className="max-h-72 space-y-1.5 overflow-auto pr-1">{shown.slice(0, 40).map(i => <li key={i.id} className="border border-[var(--ov-line)] p-2">
        <p className="text-[13px] text-white">{i.text}</p>
        <div className="ov-mono mt-1 flex flex-wrap items-center gap-2 text-[9px] uppercase tracking-wider text-[var(--ov-dim)]">
          <span>{TOOL_LABEL[i.tool] ?? i.tool}</span><span>{i.at.slice(0, 10)}</span>{i.hypothesisKeys?.length ? <span>{i.hypothesisKeys.length} linked hypotheses</span> : null}
          {i.result ? <span className={i.result === "landed" ? "text-[var(--ov-good)]" : i.result === "missed" ? "text-[var(--ov-bad)]" : ""}>{i.result}</span>
            : !mp.demo && <span className="ml-auto flex gap-1">{(["landed", "missed", "unclear"] as const).map(r => <button key={r} type="button" onClick={() => mark(i.id, r)} className={cn(ovButton, "min-h-7 px-2")}>{r}</button>)}</span>}
        </div>
      </li>)}</ul>}
    {!mp.demo && <LogLine mp={mp} />}
  </div>;
}
function LogLine({ mp }: { mp: Mindprint }) {
  const [t, setT] = useState("");
  const add = (result?: InteractionResult) => { if (!t.trim()) return; updateProfile(mp.id, m => withInteraction(m, { tool: "lab", kind: "sent", text: t, result })); setT(""); };
  return <div className="flex flex-wrap gap-2 border-t border-[var(--ov-line)] pt-2">
    <input value={t} onChange={e => setT(e.target.value)} maxLength={600} placeholder="Something you said or sent to them" aria-label="Log what you said or sent"
      className="min-h-8 flex-1 border border-[var(--ov-line)] bg-[var(--ov-bg)] px-2 text-sm text-white outline-none focus:border-[var(--ov-cyan)]" />
    <button type="button" disabled={!t.trim()} onClick={() => add("landed")} className={ovButton}>Landed</button>
    <button type="button" disabled={!t.trim()} onClick={() => add("missed")} className={ovButton}>Missed</button>
    <button type="button" disabled={!t.trim()} onClick={() => add()} className={ovButton}>Log, result later</button>
  </div>;
}

/**
 * Shown instead of an empty Omni View screen: the exact records it is missing,
 * the next real step, and tools that work with what the profile does have.
 */
export function ScreenWorkbench({ mp, screen, cov, coverage, bank, a }: { mp: Mindprint; screen: OmniScreenId; cov: ScreenCoverage; coverage: Coverage; bank: BankQuote[]; a: Actions }) {
  const ready = (Object.values(coverage.screens) as ScreenCoverage[]).filter(s => s.ok && s.screen !== screen);
  return <div className="ov-grid min-h-0 flex-1 overflow-auto p-3 sm:p-4">
    <div className="mx-auto grid max-w-6xl gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-3">
        <section className="ov-frame is-amber border border-[var(--ov-amber)]/30 bg-[var(--ov-panel)] p-3">
          <p className="ov-mono mb-1 flex items-center gap-2 text-[10px] uppercase tracking-[.2em] text-[var(--ov-amber)]"><span className="size-1.5 bg-[var(--ov-amber)]" aria-hidden /> {SCREEN_NAME[screen]} · evidence missing</p>
          <p className="mb-3 text-sm leading-relaxed text-[var(--ov-text)]">{cov.missing}</p>
          <div className="mb-3 space-y-2">{cov.reqs.map(r => <Meter key={r.label} {...r} />)}</div>
          <div className="flex flex-wrap gap-2"><StepButtons id={mp.id} steps={cov.steps} a={a} /></div>
          {ready.length > 0 && <p className="ov-mono mt-3 flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">Ready now:
            {ready.map(s => <button key={s.screen} type="button" onClick={() => a.go(s.screen)} className="border border-[var(--ov-line)] px-1.5 py-0.5 text-[var(--ov-cyan)] hover:border-[var(--ov-cyan)]">{SCREEN_NAME[s.screen]}</button>)}</p>}
        </section>
        {(screen === "voice" || screen === "mirror") && <Panel title={screen === "voice" ? "Line check · against their own words" : "Draft check · against how they write"}><LineCheck mp={mp} bank={bank} tool={screen} /></Panel>}
        <Panel title="Learning loop" id="ov-loop"><LoopReview mp={mp} /></Panel>
      </div>
      <div className="space-y-3">
        <Panel title="Coverage · this profile"><CoverageStrip c={coverage} />
          {coverage.sources.namesakes > 0 && <p className="mt-2 text-[12px] text-[var(--ov-dim)]">{coverage.sources.namesakes} saved page{coverage.sources.namesakes === 1 ? " was" : "s were"} set aside as a namesake and never count as evidence.</p>}
        </Panel>
        <Panel title={`Verbatim quotes · ${bank.length}`}><QuoteExplorer bank={bank} /></Panel>
      </div>
    </div>
  </div>;
}

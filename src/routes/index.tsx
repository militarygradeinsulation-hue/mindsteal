import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDown, ArrowRight, Crosshair, Database, FileCheck2, Fingerprint, ScanLine, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import ChartRadarDither from "@/components/ui/chart-radar-dither";
import OptionWheel from "@/components/ui/option-wheel";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MINDPRINT — Evidence-based behavioral intelligence" },
      { name: "description", content: "Read the pattern. Trace the evidence. Build a professional communication model supported by observable records." },
      { property: "og:title", content: "MINDPRINT — Read the pattern" },
      { property: "og:description", content: "Behavioral intelligence from professional evidence, not guesswork." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const LENSES = [
  { number: "01", title: "Language", detail: "Word choice, framing, tone, cadence and the words a person returns to.", tag: "Communication" },
  { number: "02", title: "Communication", detail: "Directness, detail, pacing and observable patterns across messages.", tag: "Expression" },
  { number: "03", title: "Decisions", detail: "How decisions are framed, explained and supported with evidence.", tag: "Judgment" },
  { number: "04", title: "Trust", detail: "Signals in reliability, collaboration and relationship-building.", tag: "Relationship" },
  { number: "05", title: "Priorities", detail: "Recurring subjects, emphasis and what receives the most attention.", tag: "Focus" },
  { number: "06", title: "Contradictions", detail: "Where recorded positions diverge, with context rather than accusations.", tag: "Tension" },
] as const;

const STEPS = [
  { n: "01", title: "Collect the record", body: "Add professional text, interviews, transcripts, documents or public sources. Each source stays identifiable." },
  { n: "02", title: "Trace the signal", body: "Separate observed evidence from user-provided context and inferred hypotheses." },
  { n: "03", title: "Build the model", body: "Compare patterns across records, retain contradictions and attach confidence to claims." },
  { n: "04", title: "Prepare to act", body: "Open a briefing, review the evidence, compare profiles or plan a better conversation." },
] as const;

const OUTPUTS = [
  { name: "Behavioral profile", copy: "A structured map of communication patterns, decision tendencies and attention, with evidence links." },
  { name: "Intelligence report", copy: "A printable executive document connecting conclusions to observed records and coverage." },
  { name: "Meeting briefing", copy: "Practical preparation based on supported signals and known blind spots." },
  { name: "Communication strategy", copy: "Evidence-aware ways to adjust structure, sequence, detail and phrasing." },
  { name: "Comparison", copy: "Side-by-side descriptions of differences in observable patterns; not rankings of people." },
  { name: "Evidence ledger", copy: "An auditable record of supporting excerpts, provenance and contradictions." },
] as const;

const WHEEL = ["Communication", "Decision-making", "Trust", "Priorities", "Attention", "Evidence"];
const WHEEL_COPY = [
  "Understand how a person structures and delivers a message.",
  "Trace observable reasoning, caution and action-oriented language.",
  "Review signals of confidence, collaboration and accountability.",
  "Identify what topics return consistently across the record.",
  "See which themes draw focus and how those themes change.",
  "Open the proof behind every supported hypothesis.",
];

const SAMPLE = [
  { label: "Directness", value: 76 },
  { label: "Detail", value: 63 },
  { label: "Pacing", value: 52 },
  { label: "Structure", value: 81 },
  { label: "Consistency", value: 68 },
];

function Landing() {
  const [lens, setLens] = useState(0);
  const [output, setOutput] = useState(0);

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="sticky top-0 z-40 border-b border-[color:var(--accent-border)] bg-black/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-5 py-4">
          <Logo />
          <nav aria-label="Public navigation" className="ml-auto hidden gap-6 font-mono text-[11px] uppercase tracking-[.12em] text-fg-muted md:flex">
            <a href="#lenses" className="hover:text-white">Lenses</a>
            <a href="#process" className="hover:text-white">Method</a>
            <a href="#outputs" className="hover:text-white">Outputs</a>
            <Link to="/methodology" className="hover:text-white">Guardrails</Link>
          </nav>
          <Link to="/overview" className="ms-action ms-action-primary ml-auto shrink-0 px-4 md:ml-3">Workspace <ArrowRight size={15}/></Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] border-x border-[color:var(--accent-border)]">
        <section className="grid gap-8 border-b border-[color:var(--accent-border)] px-5 py-14 md:grid-cols-[1.15fr_.85fr] md:gap-12 md:px-12 md:py-24">
          <div>
            <div className="ms-stencil-label mb-8">Behavioral intelligence / from evidence</div>
            <h1 className="ms-stencil-heading max-w-4xl text-[clamp(42px,6vw,84px)]">
              Read the pattern.<span className="block text-fg-muted">Trace the evidence.</span>
              <span className="block">Build the profile.</span>
            </h1>
            <p className="mt-8 max-w-2xl text-sm leading-7 text-fg-muted md:text-base">
              MINDPRINT organizes observable professional communication into a traceable model of how someone appears to communicate, make decisions and frame ideas. Not a personality quiz. Not a diagnosis. Every conclusion has a path back to the record.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/scan" className="ms-action ms-action-primary px-6">Run a Mindprint <ArrowRight size={15}/></Link>
              <Link to="/methodology" className="ms-action px-6">See the method</Link>
            </div>
            <div className="mt-12 flex flex-wrap items-center gap-3 border-t border-[color:var(--accent-border)] pt-4 font-mono text-[10px] uppercase tracking-[.13em] text-fg-dim">
              <ShieldCheck size={16} className="text-white" /> Evidence before inference
              <span aria-hidden="true">/</span> Explanations before conclusions
            </div>
          </div>
          <div className="ms-stencil-frame flex min-w-0 flex-col p-5">
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--accent-border)] pb-3">
              <div><div className="ms-stencil-label">Fig 01 / signal model</div><p className="mt-2 text-xs text-fg-muted">Illustrative profile, not a real person's data</p></div>
              <Fingerprint size={24} strokeWidth={1.3}/>
            </div>
            <div className="my-auto flex min-h-64 items-center justify-center py-4">
              <ChartRadarDither title="Example signal map" data={SAMPLE} className="max-w-full"/>
            </div>
            <div className="border-t border-[color:var(--accent-border)] pt-3 font-mono text-[10px] uppercase tracking-[.13em] text-fg-muted">Evidence-backed interpretations / confidence is not accuracy</div>
          </div>
        </section>

        <div className="grid grid-cols-2 border-b border-[color:var(--accent-border)] md:grid-cols-4">
          {[
            ["01", "Collect", "Documented input"],
            ["02", "Observe", "Traceable signals"],
            ["03", "Model", "Confidence attached"],
            ["04", "Review", "Human judgment"],
          ].map(([n,title,sub],i)=><div key={n} className={"min-w-0 p-5 md:p-7 " + (i%4!==3?"border-r border-[color:var(--accent-border)] ":"")}>
            <div className="ms-stencil-index">{n} / METHOD</div><div className="mt-5 text-lg font-semibold uppercase">{title}</div><p className="mt-1 text-xs text-fg-muted">{sub}</p>
          </div>)}
        </div>

        <section id="lenses" className="border-b border-[color:var(--accent-border)] px-5 py-20 md:px-12">
          <div className="ms-stencil-label">001 / signal lenses</div>
          <div className="my-7 grid items-end gap-8 md:grid-cols-2">
            <h2 className="ms-stencil-heading text-[clamp(31px,4.2vw,55px)]">What Mindprint reads</h2>
            <p className="max-w-xl text-sm leading-7 text-fg-muted">The system evaluates observable material, not private thoughts or hidden traits. Each lens is a way to organize professional evidence.</p>
          </div>
          <div className="grid gap-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)] md:grid-cols-3">
            {LENSES.map(l=><article key={l.number} className="group relative flex min-h-52 flex-col bg-black p-6 transition-colors hover:bg-[#101010]">
              <div className="flex justify-between font-mono text-[11px] uppercase tracking-[.12em] text-fg-dim"><span>{l.number} / {l.tag}</span><Crosshair size={14}/></div>
              <h3 className="mt-auto pt-8 text-xl font-semibold uppercase tracking-tight">{l.title}</h3>
              <p className="mt-3 text-xs leading-6 text-fg-muted">{l.detail}</p>
            </article>)}
          </div>
        </section>

        <section id="process" className="border-b border-[color:var(--accent-border)] px-5 py-20 md:px-12">
          <div className="ms-stencil-label">002 / methodology</div>
          <h2 className="ms-stencil-heading mb-5 mt-7 text-[clamp(31px,4.2vw,55px)]">From evidence to model.</h2>
          <p className="mb-10 max-w-2xl text-sm leading-7 text-fg-muted">A documented process, with limitations visible at every step.</p>
          <div className="grid gap-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)] md:grid-cols-4">
            {STEPS.map(s=><div key={s.n} className="flex min-h-56 flex-col bg-black p-5">
              <span className="ms-stencil-index">STEP {s.n}</span>
              <h3 className="mt-9 text-lg font-semibold uppercase tracking-tight">{s.title}</h3>
              <p className="mt-3 text-xs leading-6 text-fg-muted">{s.body}</p>
            </div>)}
          </div>
          <Link to="/methodology" className="ms-action mt-8 inline-flex px-5">Review the full methodology <ArrowRight size={15}/></Link>
        </section>

        <section className="border-b border-[color:var(--accent-border)] px-5 py-20 md:px-12">
          <div className="ms-stencil-label">003 / interactive lens selector</div>
          <h2 className="ms-stencil-heading mb-8 mt-7 text-[clamp(31px,4.2vw,55px)]">Change the lens. Keep the evidence.</h2>
          <div className="grid overflow-hidden border border-[color:var(--accent-border)] md:grid-cols-2">
            <div className="relative h-[360px] border-b border-[color:var(--accent-border)] bg-black md:border-b-0 md:border-r">
              <div aria-hidden="true" className="pointer-events-none absolute left-0 right-0 top-1/2 z-10 h-12 -translate-y-1/2 border-y border-[color:var(--accent-border)] bg-white/10"/>
              <OptionWheel items={WHEEL} defaultSelected={0} fontSize={1.8} spacing={1.75} blur={0.6} fade={0.2} inset={36} onChange={(i)=>setLens(i)} aria-label="Select a Mindprint intelligence lens" />
            </div>
            <div className="flex min-h-[300px] flex-col justify-center p-7 md:p-12">
              <span className="ms-stencil-index">Lens / {String(lens+1).padStart(2,"0")}</span>
              <h3 className="ms-stencil-heading mt-6 text-3xl md:text-4xl">{WHEEL[lens]}</h3>
              <p className="mt-5 max-w-md text-sm leading-7 text-fg-muted">{WHEEL_COPY[lens]}</p>
              <Link to="/scan" className="ms-action ms-action-primary mt-8 w-fit px-5">Start with the record <ArrowRight size={15}/></Link>
            </div>
          </div>
        </section>

        <section id="outputs" className="border-b border-[color:var(--accent-border)] px-5 py-20 md:px-12">
          <div className="ms-stencil-label">004 / deliverables</div>
          <h2 className="ms-stencil-heading mb-9 mt-7 text-[clamp(31px,4.2vw,55px)]">Intelligence you can use.</h2>
          <div className="border border-[color:var(--accent-border)]">
            <div className="grid gap-px bg-[color:var(--accent-border)] sm:grid-cols-2 lg:grid-cols-3">
              {OUTPUTS.map((o,i)=><button key={o.name} type="button" aria-pressed={output===i} onClick={()=>setOutput(i)}
                className={"min-h-32 bg-black p-5 text-left transition-colors hover:bg-[#171717] "+(output===i?"outline outline-2 -outline-offset-2 outline-[color:var(--accent-burnt)] bg-[#121212]":"")}>
                <span className="ms-stencil-index">OUTPUT {String(i+1).padStart(2,"0")}</span>
                <div className="mt-6 flex items-end justify-between gap-3 font-mono text-sm font-semibold uppercase"><span>{o.name}</span><ArrowRight size={16}/></div>
              </button>)}
            </div>
            <div className="flex flex-col gap-4 border-t border-[color:var(--accent-border)] bg-[#0f0f0f] p-6 md:flex-row md:items-end md:justify-between">
              <div><div className="ms-stencil-index">Selected output / {String(output+1).padStart(2,"0")}</div>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-fg-muted">{OUTPUTS[output].copy}</p></div>
              <Link to="/overview" className="ms-action shrink-0 px-5">Open the workspace <ArrowRight size={15}/></Link>
            </div>
          </div>
        </section>

        <section className="px-5 py-20 md:px-12">
          <div className="ms-stencil-label">005 / accountable analysis</div>
          <div className="grid items-end gap-8 md:grid-cols-[1.3fr_.7fr]">
            <div>
              <h2 className="ms-stencil-heading text-[clamp(31px,4.2vw,55px)]">The claim is not enough.<span className="block text-fg-muted">Show the evidence.</span></h2>
              <p className="mt-6 max-w-xl text-sm leading-7 text-fg-muted">Open any supported claim, examine its quoted records, see contradictions and understand what the current data cannot establish. Existing profiles and reports remain available from your workspace.</p>
            </div>
            <div className="flex flex-col gap-3">
              <Link to="/reports" className="ms-action ms-action-primary px-5">View intelligence reports <FileCheck2 size={16}/></Link>
              <Link to="/evidence" className="ms-action px-5">Review the evidence ledger <Database size={16}/></Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1240px] flex-col gap-5 border-x border-t border-[color:var(--accent-border)] px-5 py-9 text-xs text-fg-muted md:flex-row md:items-center md:justify-between">
        <Logo small/>
        <div className="font-mono text-[10px] uppercase tracking-[.12em]">Evidence / Signals / Models / Briefings</div>
        <div className="flex items-center gap-5 font-mono text-[10px] uppercase tracking-[.12em]">
          <Link to="/methodology" className="hover:text-white">Methodology</Link>
          <Link to="/overview" className="hover:text-white">Workspace</Link>
          <a href="#lenses" className="flex items-center gap-1 hover:text-white">Top <ArrowDown size={12} className="rotate-180"/></a>
        </div>
      </footer>
    </div>
  );
}

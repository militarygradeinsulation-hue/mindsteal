import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ChevronDown, Crosshair, Database, FileCheck2, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { PublicScanFunnel } from "@/components/mp/public-scan-funnel";
import { PackageCheckout } from "@/components/mp/package-checkout";
import { BusinessXrayDemo } from "@/components/mp/business-xray-demo";
import { PublicCollapsibleSection, COPYRIGHT_TEXT } from "@/components/mp/public-collapsible-section";
import OptionWheel from "@/components/ui/option-wheel";
import { PUBLIC_ORIGIN, homepageStructuredData, jsonLd } from "@/lib/mindprint/public-seo";
import { NOTEBOOK_RESEARCH_SOURCES, researchSourceSummary } from "@/lib/mindprint/research/work-life-sources";
import { getHomepageMindprintShowcase } from "@/lib/mindprint/report-share.functions";
import { getHomepageGoldenShowcase } from "@/lib/mindprint/golden-showcase.functions";

export const Route = createFileRoute("/")({
  loader: async () => { const [mindprints,goldenReports]=await Promise.all([getHomepageMindprintShowcase(),getHomepageGoldenShowcase()]); return {mindprints,goldenReports}; },
  head: () => ({
    meta: [
      { title: "LinkedIn Profile Intelligence | Mindprint Software by Aetheris" },
      { name: "description", content: "Scan an authorized LinkedIn URL for a free, evidence-backed professional communication preview. Company Scan, Mindprint, or both for $200 each option." },
      { property: "og:title", content: "Mindprint Software by Aetheris" },
      { property: "og:description", content: "Try a free, source-aware LinkedIn profile scan. Choose a $200 Company Scan, a $200 Mindprint, or both together for $200." },
      { property: "og:url", content: PUBLIC_ORIGIN + "/" },
      { property: "og:site_name", content: "Mindprint Software by Aetheris" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: PUBLIC_ORIGIN + "/" }],
    scripts: [{ type: "application/ld+json", children: jsonLd(homepageStructuredData) }],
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

function FeaturedReportCard({ person, index }: {
  person: { id: string; url: string; name: string; headline: string; photoUrl: string; fallbackPhotoUrl: string; portraitSources: string[] };
  index: number;
}) {
  const [imageIndex, setImageIndex] = useState(0);
  const images = person.portraitSources?.length ? person.portraitSources : [person.photoUrl, person.fallbackPhotoUrl].filter(Boolean);
  return <a href={person.url} rel="noreferrer" aria-label={"Read the Mindprint Intel report for " + person.name}
    className="group flex min-w-0 flex-col overflow-hidden border border-[#553b2c] bg-[#080808] transition-all hover:border-[#e1a16f] hover:bg-[#17110d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e1a16f]">
    <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-[#1d1814]">
      {imageIndex < images.length
        ? <img src={images[imageIndex]} alt={person.name} loading="lazy" referrerPolicy="no-referrer"
            onError={() => setImageIndex(i => i + 1)}
            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.04]" />
        : <span className="font-display text-5xl text-[#e1a16f]" aria-hidden="true">
            {person.name === "Mindprint report" ? String(index + 1).padStart(2, "0") : person.name.split(" ").map(part => part[0]).slice(0, 2).join("")}
          </span>}
      <span className="absolute bottom-2 left-2 bg-black/85 px-2 py-1 font-mono text-[9px] uppercase tracking-[.1em] text-[#e1a16f]">Full Intel report</span>
    </div>
    <div className="flex flex-1 flex-col p-3 sm:p-4">
      <span className="font-mono text-[10px] uppercase tracking-wide text-[#e1a16f]">Mindprint / {String(index + 1).padStart(2, "0")}</span>
      <h3 className="mt-2 text-base font-semibold leading-snug text-white sm:text-lg">
        {person.name === "Mindprint report" ? "Explore Mindprint " + String(index + 1).padStart(2, "0") : person.name}
      </h3>
      <p className="mt-2 flex-1 text-xs leading-5 text-white/60">{person.headline || "Explore an intelligence report and the evidence behind it."}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[#e1a16f]">
        Open full report <ArrowRight size={14} />
      </span>
    </div>
  </a>;
}


function Landing() {
  const {mindprints: featuredReports, goldenReports} = Route.useLoaderData();
  const [lens, setLens] = useState(0);
  const [output, setOutput] = useState(0);
  const navigationRef = useRef<HTMLDetailsElement>(null);

  // Opening a compact section by hash must still work for shared URLs and
  // the existing #lenses, #process and #outputs links.
  useEffect(() => {
    const revealHash = () => {
      const id = window.location.hash.slice(1);
      if (!["lenses", "process", "outputs", "guardrails"].includes(id)) return;
      const section = document.getElementById(id) as HTMLDetailsElement | null;
      if (!section) return;
      section.open = true;
    };
    revealHash();
    window.addEventListener("hashchange", revealHash);
    return () => window.removeEventListener("hashchange", revealHash);
  }, []);

  const openSection = (id: string) => {
    const section = document.getElementById(id) as HTMLDetailsElement | null;
    if (section) section.open = true;
    navigationRef.current?.removeAttribute("open");
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="sticky top-0 z-40 border-b border-[color:var(--accent-border)] bg-black/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-4 md:gap-5 md:px-5">
          <Logo />
          <details ref={navigationRef} className="group relative ml-auto">
            <summary className="ms-action flex cursor-pointer list-none items-center gap-2 px-3 font-mono text-[10px] uppercase tracking-[.12em] text-fg-muted hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d39266] [&::-webkit-details-marker]:hidden">
              Explore <ChevronDown size={14} aria-hidden="true" className="transition-transform group-open:rotate-180" />
            </summary>
            <nav aria-label="Explore Mindprint" className="absolute right-0 top-full z-50 mt-2 w-[min(240px,85vw)] border border-[color:var(--accent-border)] bg-[#0a0a0a] p-1 font-mono text-[11px] uppercase tracking-[.11em] shadow-2xl">
              <a href="#lenses" onClick={() => openSection("lenses")} className="block px-4 py-3 text-fg-muted hover:bg-[#171717] hover:text-white focus-visible:bg-[#171717]">Lenses</a>
              <a href="#process" onClick={() => openSection("process")} className="block px-4 py-3 text-fg-muted hover:bg-[#171717] hover:text-white focus-visible:bg-[#171717]">Method</a>
              <a href="#outputs" onClick={() => openSection("outputs")} className="block px-4 py-3 text-fg-muted hover:bg-[#171717] hover:text-white focus-visible:bg-[#171717]">Outputs</a>
              <a href="#business-xray-demo" onClick={() => navigationRef.current?.removeAttribute("open")} className="block px-4 py-3 text-fg-muted hover:bg-[#171717] hover:text-white focus-visible:bg-[#171717]">Business X-Ray demo</a>
              <section aria-labelledby="golden-examples-heading" className="border-b border-[color:var(--accent-border)] bg-[#0b0b0b] px-4 py-7 sm:px-8 md:py-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div><p className="font-mono text-[10px] uppercase tracking-[.18em] text-[#e1a16f]">Company intelligence / Golden Reports</p>
              <h2 id="golden-examples-heading" className="ms-stencil-heading mt-2 text-2xl sm:text-3xl">Explore Golden Reports</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">See how Aetheris examines company operations, decision chains and possible friction. Only reports approved for public viewing appear here.</p>
            </div>
            {goldenReports.length>0&&<span className="font-mono text-[10px] uppercase text-white/55">{goldenReports.length} public examples</span>}
          </div>
          {goldenReports.length>0 ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {goldenReports.map(report=><a key={report.url} href={report.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-56 flex-col border border-[#553b2c] bg-[#11100e] p-5 transition-colors hover:border-[#e1a16f] hover:bg-[#1b130e]">
              <div className="font-mono text-[10px] uppercase tracking-widest text-[#e1a16f]">{report.industry||"Company analysis"}</div>
              <h3 className="mt-5 text-lg font-semibold leading-snug text-white">{report.title}</h3>
              <p className="mt-3 flex-1 text-xs leading-6 text-white/65">{report.summary||"Open the approved public Golden Report to examine the company intelligence."}</p>
              <span className="mt-5 inline-flex items-center gap-2 text-xs font-semibold uppercase text-[#e1a16f]">View Golden Report <ArrowRight size={15}/></span>
            </a>)}
          </div> : <div className="border border-[#553b2c] bg-[#11100e] p-6 text-sm text-white/65">
            Public Golden Report examples are being prepared. Private company reports are never displayed without approval.
          </div>}
        </section>
        <Link to="/council" onClick={() => navigationRef.current?.removeAttribute("open")} className="block px-4 py-3 text-[#e2a277] hover:bg-[#171717] hover:text-white">Intelligence Council</Link>
              <Link to="/methodology" onClick={() => navigationRef.current?.removeAttribute("open")} className="block px-4 py-3 text-fg-muted hover:bg-[#171717] hover:text-white focus-visible:bg-[#171717]">Guardrails</Link>
            </nav>
          </details>
          <Link to="/overview" className="ms-action shrink-0 px-3 md:px-4">
            <span className="sm:hidden">Workspace</span>
            <span className="hidden sm:inline">Existing workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] border-x border-[color:var(--accent-border)]">
        <section aria-label="Mindprint owner Joseph Toney" className="border-b border-[#8b5026] bg-black">
          <a href="https://www.linkedin.com/in/thejosephtoney" target="_blank" rel="noopener noreferrer"
            aria-label="Meet Mindprint creator Joseph Toney on LinkedIn"
            title="View Joseph Toney on LinkedIn"
            className="group block w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#e1a16f]">
            <img src="/owner-architect-banner.svg" alt="The Architect. I answer the: Why Me, Why Them, Why Now. This isn't feel-good consulting. Cry or let's fix it."
              width={1125} height={390} loading="eager"
              className="block h-auto w-full object-contain transition-opacity group-hover:opacity-90"/>
          </a>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-8">
            <div className="font-mono text-[10px] uppercase tracking-[.16em] text-[#e1a16f]">The Creator · Joseph Toney · Owner of Mindprint</div>
            <a href="https://www.linkedin.com/in/thejosephtoney" target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-2 text-xs text-white/75 underline underline-offset-4 hover:text-[#e1a16f]">Connect with Joseph on LinkedIn <ArrowRight size={14} aria-hidden="true"/></a>
          </div>
        </section>
        <PackageCheckout />
        <section id="pricing" aria-label="Mindprint pricing" className="border-b border-[#8b5026] bg-[#090909] px-4 py-9 sm:px-8">
          <div className="font-mono text-xs uppercase tracking-[.15em] text-[#e1a16f]">Straightforward pricing</div>
          <h2 className="mt-3 text-3xl font-semibold text-white">Find the friction first.</h2>
          <p className="mt-2 text-sm text-white/65">One-time pricing. Choose the intelligence you need.</p>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {[
              {title:"Company Scan",detail:"Research the company, its operations and potential sources of friction.",featured:false},
              {title:"Mindprint",detail:"Examine a person's communication, decisions and professional evidence.",featured:false},
              {title:"Company Scan + Mindprint",detail:"Understand the business and the person together. Both reports for one price.",featured:true},
            ].map(item=><article key={item.title} className={`flex flex-col border p-5 ${item.featured?"border-[#e1a16f] bg-[#1b120c]":"border-[#4a3930] bg-[#101010]"}`}>
              {item.featured&&<span className="mb-3 font-mono text-[10px] uppercase tracking-widest text-[#e1a16f]">Both included</span>}
              <h3 className="text-lg font-semibold">{item.title}</h3>
              <div className="mt-4 font-mono text-4xl font-bold text-white">$200</div>
              <p className="mt-1 text-xs text-white/60">One-time</p>
              <p className="mt-4 flex-1 text-sm leading-6 text-white/70">{item.detail}</p>
              <a href="#package-checkout" className="mt-5 inline-flex min-h-11 items-center justify-center border border-[#b77850] px-4 text-sm font-semibold text-[#e1a16f] hover:bg-[#352319]">Request {item.title} <ArrowRight size={15} className="ml-2"/></a>
            </article>)}
          </div>
          <p className="mt-4 text-xs text-white/50">Secure Stripe checkout is available above when payment configuration is active. Venmo payments require manual confirmation.</p>
        </section>
        <section aria-label="Aetheris business research and Mindprint actions" className="border-b border-[#8b5026] bg-[#16100c] px-4 py-5 sm:px-6 md:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[#e1a16f]">Aetheris Technology · Business Forensics</p>
              <h2 className="mt-2 text-xl font-semibold leading-snug text-white sm:text-2xl">What is your company losing through its people, processes, and systems?</h2>
              <p className="mt-2 text-sm leading-6 text-white/75">I study your company as one connected system, identify where value slips away, and show how I can help recover it—without another unnecessary subscription or tool.</p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto lg:shrink-0 lg:flex-col">
              <a href="https://aetheris.technology/" target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 border border-[#e1a16f] bg-[#e1a16f] px-5 py-3 text-center font-mono text-xs font-bold uppercase tracking-wide text-black transition-colors hover:bg-[#f3be8e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                See how I can help your company <ArrowRight size={16} aria-hidden="true" />
              </a>
              <a href="#try-mindprint"
                className="inline-flex min-h-12 items-center justify-center gap-2 border border-[#8b5026] px-5 py-3 text-center font-mono text-xs font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#312117] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                Create a Mindprint <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
        <section aria-labelledby="public-examples-heading" className="border-b border-[color:var(--accent-border)] bg-[#0c0b0a] px-4 py-6 sm:px-6 md:px-8 md:py-9">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[.18em] text-[#e1a16f]">See the intelligence first</p>
              <h2 id="public-examples-heading" className="ms-stencil-heading mt-2 text-2xl sm:text-3xl">Explore Real Mindprints</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">Select a person to open their shared Mindprint intelligence report. Explore the Quick, Full and Intel views without a login or a view limit.</p>
            </div>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-white/55">4 reports · Unlimited viewing</span>
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            {featuredReports.map((person: Parameters<typeof FeaturedReportCard>[0]["person"], index: number) => <FeaturedReportCard key={person.id} person={person} index={index} />)}
          </div>
          <p className="mt-4 text-xs leading-5 text-white/55">These shared reports contain evidence-based professional interpretations, not psychological diagnoses. Report owners may revoke a link at any time.</p>
        </section>
        <Link to="/council" className="flex min-w-0 items-center justify-between gap-3 border-b border-[color:var(--accent-border)] bg-[#17110d] px-4 py-4 text-white hover:bg-[#24180f] md:px-8">
          <span className="min-w-0"><span className="block font-semibold text-[#e2a277]">Intelligence Council</span><span className="mt-1 block text-xs text-white/75">Brainstorm with up to five perspectives. Open your private workspace.</span></span>
          <ArrowRight size={20} className="shrink-0 text-[#e2a277]" aria-hidden="true" />
        </Link>
        <PublicScanFunnel />
        <BusinessXrayDemo />

        <PublicCollapsibleSection id="lenses" number="001" label="Signal lenses" title="Lenses" description="Six ways to understand professional communication, decisions, priorities and trust.">
          <p className="mb-6 max-w-2xl text-sm leading-7 text-fg-muted">Mindprint organizes observable professional material, not private thoughts or hidden personality traits. Each lens links interpretations back to source evidence.</p>
          <div className="grid gap-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)] md:grid-cols-3">
            {LENSES.map(l => <article key={l.number} className="group relative flex min-h-44 flex-col bg-black p-6 transition-colors hover:bg-[#101010]">
              <div className="flex justify-between font-mono text-[11px] uppercase tracking-[.12em] text-fg-dim"><span>{l.number} / {l.tag}</span><Crosshair size={14}/></div>
              <h3 className="mt-auto pt-8 text-xl font-semibold uppercase tracking-tight">{l.title}</h3>
              <p className="mt-3 text-xs leading-6 text-fg-muted">{l.detail}</p>
            </article>)}
          </div>
          <div className="mt-10">
            <div className="ms-stencil-label mb-4">Interactive lens selector</div>
            <div className="grid overflow-hidden border border-[color:var(--accent-border)] md:grid-cols-2">
              <div className="relative h-[300px] border-b border-[color:var(--accent-border)] bg-black md:border-b-0 md:border-r">
                <div aria-hidden="true" className="pointer-events-none absolute left-0 right-0 top-1/2 z-10 h-12 -translate-y-1/2 border-y border-[color:var(--accent-border)] bg-white/10" />
                <OptionWheel items={WHEEL} defaultSelected={0} fontSize={1.8} spacing={1.75} blur={0.6} fade={0.2} inset={36} onChange={i => setLens(i)} aria-label="Select a Mindprint intelligence lens" />
              </div>
              <div className="flex min-h-[280px] flex-col justify-center p-7 md:p-10">
                <span className="ms-stencil-index">Lens / {String(lens + 1).padStart(2, "0")}</span>
                <h3 className="ms-stencil-heading mt-6 text-3xl">{WHEEL[lens]}</h3>
                <p className="mt-5 max-w-md text-sm leading-7 text-fg-muted">{WHEEL_COPY[lens]}</p>
                <Link to="/scan" className="ms-action ms-action-primary mt-8 w-fit px-5">Start with the record <ArrowRight size={15} /></Link>
              </div>
            </div>
          </div>
        </PublicCollapsibleSection>

        <PublicCollapsibleSection id="process" number="002" label="Method" title="How Mindprint works" description="Collect. Observe. Model. Review. A transparent process, not a personality quiz.">
          <div className="mb-8 grid grid-cols-2 border border-[color:var(--accent-border)] md:grid-cols-4">
            {[
              ["01", "Collect", "Documented input"],
              ["02", "Observe", "Traceable signals"],
              ["03", "Model", "Confidence attached"],
              ["04", "Review", "Human judgment"],
            ].map(([n,title,sub],i) => <div key={n} className={"min-w-0 p-5 " + (i < 3 ? "border-r border-[color:var(--accent-border)] " : "")}>
              <div className="ms-stencil-index">{n} / METHOD</div><div className="mt-5 text-lg font-semibold uppercase">{title}</div><p className="mt-1 text-xs text-fg-muted">{sub}</p>
            </div>)}
          </div>
          <div className="grid gap-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)] md:grid-cols-4">
            {STEPS.map(s => <div key={s.n} className="flex min-h-48 flex-col bg-black p-5">
              <span className="ms-stencil-index">STEP {s.n}</span>
              <h3 className="mt-8 text-lg font-semibold uppercase tracking-tight">{s.title}</h3>
              <p className="mt-3 text-xs leading-6 text-fg-muted">{s.body}</p>
            </div>)}
          </div>
          <Link to="/methodology" className="ms-action mt-7 inline-flex px-5">Full methodology and guardrails <ArrowRight size={15} /></Link>
        </PublicCollapsibleSection>

        <PublicCollapsibleSection id="outputs" number="003" label="Deliverables" title="Outputs" description="Profiles, full intelligence reports, meeting prep, comparisons and evidence ledgers.">
          <div className="border border-[color:var(--accent-border)]">
            <div className="grid gap-px bg-[color:var(--accent-border)] sm:grid-cols-2 lg:grid-cols-3">
              {OUTPUTS.map((o,i) => <button key={o.name} type="button" aria-pressed={output === i} onClick={() => setOutput(i)}
                className={"min-h-32 bg-black p-5 text-left transition-colors hover:bg-[#171717] " + (output===i ? "outline outline-2 -outline-offset-2 outline-[color:var(--accent-burnt)] bg-[#121212]" : "")}>
                <span className="ms-stencil-index">OUTPUT {String(i + 1).padStart(2, "0")}</span>
                <div className="mt-6 flex items-end justify-between gap-3 font-mono text-sm font-semibold uppercase"><span>{o.name}</span><ArrowRight size={16}/></div>
              </button>)}
            </div>
            <div className="flex flex-col gap-4 border-t border-[color:var(--accent-border)] bg-[#0f0f0f] p-6 md:flex-row md:items-end md:justify-between">
              <div><div className="ms-stencil-index">Selected output / {String(output + 1).padStart(2, "0")}</div><p className="mt-3 max-w-2xl text-sm leading-7 text-fg-muted">{OUTPUTS[output].copy}</p></div>
              <Link to="/overview" className="ms-action shrink-0 px-5">Open the workspace <ArrowRight size={15}/></Link>
            </div>
          </div>
        </PublicCollapsibleSection>

        <PublicCollapsibleSection id="guardrails" number="004" label="Guardrails" title="Responsible intelligence" description="Source traceability, known limits and human review before consequential decisions.">
          <p className="mb-7 max-w-2xl text-sm leading-7 text-fg-muted">Mindprint does not diagnose people, infer sensitive attributes or promise to predict anyone's decisions. Each supported interpretation is a hypothesis with a path to the evidence and clear areas of uncertainty.</p>
          <div className="grid gap-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)] md:grid-cols-3">
            {[
              ["Evidence before inference", "Each claim should lead back to the professional source that supports it."],
              ["Confidence, not certainty", "Scores reflect available evidence, not a scientific measurement or prediction."],
              ["Human judgment matters", "No Mindprint should be the sole basis of hiring, promotion or other major decisions."],
            ].map(([title, body]) => <div key={title} className="bg-black p-6">
              <ShieldCheck size={20} className="text-[#d39266]"/>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-3 text-xs leading-6 text-fg-muted">{body}</p>
            </div>)}
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/methodology" className="ms-action ms-action-primary px-5">Read all guardrails <ArrowRight size={15}/></Link>
            <Link to="/evidence" className="ms-action px-5">Evidence ledger <Database size={15}/></Link>
            <Link to="/reports" className="ms-action px-5">Intelligence reports <FileCheck2 size={15}/></Link>
          </div>
        </PublicCollapsibleSection>
        <PublicCollapsibleSection id="research" number="005" label="Research" title="Our research sources" description="Read the published references behind our workplace research and understand what they do and do not establish.">
          <p className="mb-5 max-w-3xl text-sm leading-7 text-fg-muted">Our research library informs how we examine observable workplace conditions, communication and organizational processes. Research provides context; it does not independently prove a conclusion about a scanned person. Each individual observation requires its own traceable source.</p>
          <p className="mb-6 font-mono text-xs text-fg-muted">{researchSourceSummary().verified} source-verified references · {researchSourceSummary().unverified} bibliography entries awaiting review</p>
          <div className="grid gap-3 md:grid-cols-3">
            {NOTEBOOK_RESEARCH_SOURCES.filter(s => s.reviewStatus === "source-verified" && s.url).map(s => <article key={s.id} className="flex flex-col border border-[color:var(--accent-border)] bg-black p-5">
              <span className="ms-stencil-index">VERIFIED REFERENCE / {s.type || "Research"}</span>
              <h3 className="mt-4 text-base font-semibold leading-6">{s.title}</h3>
              <a className="mt-auto inline-flex items-center gap-2 pt-5 text-sm text-[#d39266] underline underline-offset-4" href={s.url} target="_blank" rel="noopener noreferrer">Read original source <ArrowRight size={14}/></a>
            </article>)}
          </div>
          <details className="mt-6 border border-[color:var(--accent-border)] p-5">
            <summary className="cursor-pointer text-sm font-semibold">View additional research bibliography ({researchSourceSummary().unverified} entries)</summary>
            <p className="mt-3 text-xs text-fg-muted">These titles are being reviewed. They are not presented as verified support for Mindprint findings.</p>
            <ul className="mt-4 grid gap-2 md:grid-cols-2">{NOTEBOOK_RESEARCH_SOURCES.filter(s => s.reviewStatus === "title-only").map(s => <li key={s.id} className="border-b border-[color:var(--accent-border)] py-2 text-xs text-fg-muted">{s.title}</li>)}</ul>
          </details>
          <Link to="/methodology" className="ms-action mt-6 inline-flex px-5">Review our methodology <ArrowRight size={15}/></Link>
        </PublicCollapsibleSection>

      </main>

      <footer className="mx-auto max-w-[1240px] border-x border-t border-[color:var(--accent-border)] px-5 py-8 text-xs text-fg-muted md:px-12">
        <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <Logo small />
          <div className="flex flex-wrap items-center gap-5 font-mono text-[10px] uppercase tracking-[.12em]">
            <Link to="/how-it-works" className="hover:text-white">How it works / FAQ</Link>
            <Link to="/methodology" className="hover:text-white">Methodology</Link>
            <Link to="/privacy" className="hover:text-white">Privacy</Link>
            <Link to="/purchase-info" className="hover:text-white">Payment & delivery</Link>
            <Link to="/overview" className="hover:text-white">Workspace</Link>
            <a href="#try-mindprint" className="flex items-center gap-1 hover:text-white">Back to scan <ArrowDown size={12} className="rotate-180" /></a>
          </div>
        </div>
        <p className="mt-6 border-t border-[color:var(--accent-border)] pt-5 font-mono text-[10px] leading-6 tracking-[.04em] text-fg-muted">{COPYRIGHT_TEXT}</p>
      </footer>
    </div>
  );
}

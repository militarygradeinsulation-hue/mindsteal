import { LovablePartnerSpotlight } from "@/components/LovablePartnerSpotlight";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ChevronDown } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { QualificationCheck } from "@/components/mp/qualification-check";
import { HomepageBrain } from "@/components/mp/homepage-brain";
import { BrainCodeLookup } from "@/components/mp/brain-code-lookup";
import HalftoneWordmarkFooter from "@/components/ui/halftone-wordmark-footer";
import { LiquidMetalButton } from "@/components/ui/liquid-metal-button";
import LiquidMetalShader from "@/components/ui/liquid-metal-shader";
import { publicPageHead, homepageStructuredData } from "@/lib/mindprint/public-seo";
import { getHomepageMindprintShowcase } from "@/lib/mindprint/report-share.functions";

export const Route = createFileRoute("/")({
  loader: async () => ({ mindprints: await getHomepageMindprintShowcase() }),
  head: () => publicPageHead(
    "/",
    "Mindprint by Aetheris | AI Business & Professional Intelligence",
    "Explore evidence-backed business intelligence, professional communication research, Golden Reports and interactive Mind Space. Request a free three-minute demo.",
    { schema: homepageStructuredData },
  ),
  component: Landing,
});

function FeaturedReportCard({ person, index }: {
  person: { id: string; url: string; name: string; headline: string; photoUrl: string; fallbackPhotoUrl: string; portraitSources: string[]; isSharedReport: boolean };
  index: number;
}) {
  const [imageIndex, setImageIndex] = useState(0);
  const images = person.portraitSources?.length ? person.portraitSources : [person.photoUrl, person.fallbackPhotoUrl].filter(Boolean);
  return <a href={person.url} rel="noreferrer nofollow" aria-label={(person.isSharedReport ? "Read the shared Mindprint Intel report for " : "View public Mindprint example for ") + person.name}
    className="mp-glass-card group flex min-w-0 flex-col overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
    <div className="mp-glass-portrait relative flex aspect-[4/3] items-center justify-center overflow-hidden">
      {imageIndex < images.length
        ? <img src={images[imageIndex]} alt={person.name} loading="lazy" referrerPolicy="no-referrer"
            onError={() => setImageIndex(i => i + 1)}
            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.04]" />
        : <span className="font-display text-5xl text-[#dce8f7]" aria-hidden="true">
            {person.name.split(" ").map(part => part[0]).slice(0, 2).join("")}
          </span>}
      <span className="absolute bottom-2 left-2 bg-black/85 px-2 py-1 font-mono text-[9px] uppercase tracking-[.1em] text-[#dce8f7]">{person.isSharedReport ? "Full Intel report" : "Public example"}</span>
    </div>
    <div className="flex flex-1 flex-col p-3 sm:p-4">
      <span className="font-mono text-[10px] uppercase tracking-wide text-[#dce8f7]">Mindprint / {String(index + 1).padStart(2, "0")}</span>
      <h3 className="mt-2 text-base font-semibold leading-snug text-white sm:text-lg">
        {person.name}
      </h3>
      <p className="mt-2 flex-1 text-xs leading-5 text-white/60">{person.headline || "Explore an intelligence report and the evidence behind it."}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[#dce8f7]">
        {person.isSharedReport ? "Open full report" : "Open public example"} <ArrowRight size={14} />
      </span>
    </div>
  </a>;
}


const goldenReportExamples = [
  {
    id: "stay-dry-roofing",
    name: "Stay Dry Roofing",
    sector: "Roofing / Home Services",
    date: "October 29, 2026",
    pages: 21,
    exposure: "$865,835–$1,862,291",
    findings: 18,
    keyIssue: "Lead capture, search visibility and proof are not working together.",
    summary: "A 21-page business forensic review of sales conversion, lead hygiene, search visibility and brand messaging.",
    highlights: ["Contact routes exist but vary across pages", "Lead workflow and response ownership need verification", "Review volume is strong, but website proof could be clearer"],
  },
  {
    id: "joe-degrandis",
    name: "Degrandis Consulting",
    sector: "Professional Services",
    date: "September 25, 2026",
    pages: 22,
    exposure: "$378,065–$469,306",
    findings: 20,
    keyIssue: "Unclear contact paths and insufficient conversion proof.",
    summary: "A 22-page review of the website, acquisition friction, positioning, lead capture and remediation priorities.",
    highlights: ["Primary call to action requires a clearer next step", "Public-facing case studies were not surfaced in the scan", "Website crawl limitations require additional validation"],
  },
  {
    id: "joe-ciuni",
    name: "GPD Group",
    sector: "Architecture / Engineering",
    date: "September 28, 2026",
    pages: 24,
    exposure: "$333,101–$437,080",
    findings: 20,
    keyIssue: "Conversion friction despite a substantive service offering.",
    summary: "A 24-page audit of positioning, sales-path clarity, search visibility and brand performance.",
    highlights: ["Initial call to action can be more decisive", "Website search descriptions and structured data need review", "More direct outcome proof can support buyer confidence"],
  },
  {
    id: "hamida-architects",
    name: "Hamida Architects",
    sector: "Architecture / Design",
    date: "November 8, 2026",
    pages: 71,
    exposure: "$217,651–$353,599",
    findings: 18,
    keyIssue: "A combined business audit and growth-asset blueprint.",
    summary: "A 71-page report covering business friction, brand direction, imagery, content plans and priority improvements.",
    highlights: ["The public-site audit reviewed five pages", "Growth assets include brand direction and prepared content", "Operational revenue assumptions require internal validation"],
  },
] as const;

function Landing() {
  const {mindprints: featuredReports} = Route.useLoaderData();
  const navigationRef = useRef<HTMLDetailsElement>(null);
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const [allowHeroMotion, setAllowHeroMotion] = useState(false);
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);

  useEffect(() => {
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData ?? false;
    setAllowHeroMotion(!reduceMotion && !saveData);
  }, []);

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video || !allowHeroMotion || heroVideoFailed) return;
    // Continuous hero playback: do not pause when the visitor scrolls away.
    // Browsers can suspend media in background tabs, so resume on return.
    video.loop = true;
    const resumeWhenVisible = () => {
      if (document.visibilityState === "visible" && video.paused) {
        void video.play().catch(() => { /* The linked image poster remains usable. */ });
      }
    };
    resumeWhenVisible();
    document.addEventListener("visibilitychange", resumeWhenVisible);
    return () => document.removeEventListener("visibilitychange", resumeWhenVisible);
  }, [allowHeroMotion, heroVideoFailed]);

  return (
    <div className="mp-glass-site relative isolate min-h-screen text-white">
      <LiquidMetalShader aria-hidden="true" interactive={false} baseColor="#05070b" metalColor="#26394d" highlightColor="#9b674f" distortion={0.86} scale={0.9} speed={0.3} pixelRatio={1} className="mp-ambient-metal pointer-events-none fixed inset-0 z-0 h-[100dvh] w-full opacity-85" />
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-black/25 via-black/30 to-black/55" />
      <header className="mp-glass-header sticky top-0 z-40 border-b backdrop-blur-md">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-2 px-3 py-3 md:gap-5 md:px-5">
          <Logo />
          <details ref={navigationRef} className="group relative ml-auto">
            <summary className="ms-action flex cursor-pointer list-none items-center gap-2 px-3 font-mono text-[10px] uppercase tracking-[.12em] text-fg-muted hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d39266] [&::-webkit-details-marker]:hidden">
              Explore <ChevronDown size={14} aria-hidden="true" className="transition-transform group-open:rotate-180" />
            </summary>
            <nav aria-label="Explore Mindprint" className="mp-glass-nav absolute right-0 top-full z-50 mt-2 w-[min(240px,85vw)] p-1 font-mono text-[11px] uppercase tracking-[.11em]">

        <a href="#brain-code" onClick={() => navigationRef.current?.removeAttribute("open")} className="block px-4 py-3 text-[#e6ad86] hover:bg-[#171717] hover:text-white">Brain Code lookup</a>
              <Link to="/council" onClick={() => navigationRef.current?.removeAttribute("open")} className="block px-4 py-3 text-[#dce8f7] hover:bg-[#171717] hover:text-white">Intelligence Council</Link>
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

      <main className="relative z-10 mx-auto max-w-[1240px]">
        <section aria-labelledby="mindprint-cta-heading" className="mp-proof-hero px-3 pt-5 pb-8 sm:px-6 sm:pt-8 md:px-8 md:pt-10">
          <div className="relative max-w-5xl">
            <p className="font-mono text-xs font-bold uppercase tracking-[.18em] text-[#e6ad86]">Mindprint by Aetheris · Human intelligence meets business intelligence</p>
            <h1 id="mindprint-cta-heading" className="mt-5 max-w-5xl font-display text-[clamp(2.05rem,5.7vw,4.65rem)] font-extrabold leading-[1.1] tracking-[-.035em] text-white">
              What if I told you I could use <span className="text-[#e6ad86]">YOUR brain</span> to create solutions to your own business problems?
            </h1>
            <p className="mt-5 max-w-4xl text-lg font-semibold leading-relaxed text-white/95 sm:text-2xl">Your knowledge. Your experience. Your decision patterns. Your way of thinking.</p>
            <p className="mt-3 max-w-3xl text-base leading-7 text-white/80 sm:text-lg">Combined with artificial intelligence, business forensics, and systems architecture.</p>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-white/75">Mindprint connects documented professional communication with business intelligence. Explore source-linked dossiers, Golden Reports and an interactive 3D Mind Space to understand evidence, prepare meetings and identify areas to investigate. <Link to="/how-it-works" className="font-medium text-[#e6ad86] underline underline-offset-4">See how Mindprint works.</Link></p>
            <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <LiquidMetalButton href="#qualification-rules-heading" label="Request my free three-minute demo" ariaLabel="Request a free three-minute demonstration for your company" className="w-full sm:w-auto" />
              <p className="text-sm font-medium text-white/75">No commitment. Just evidence.</p>
            </div>
            <div className="mt-7 rounded-2xl border border-white/15 bg-[#0c131d]/80 p-4 sm:p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-[.14em] text-[#e6ad86]">Now consider three questions:</p>
              <ol className="mt-4 grid gap-3 md:grid-cols-3">
                {[
                  "How do I get AI to recommend my business?",
                  "Does AI recommend my business today?",
                  "How do I create an AI agent that thinks and operates on my behalf?",
                ].map((question,index)=><li key={question} className="min-w-0 rounded-xl border border-white/15 bg-white/[.045] p-4 sm:p-5">
                  <span className="font-mono text-xs font-semibold tracking-widest text-[#e6ad86]">0{index+1}</span>
                  <p className="mt-2 text-base font-semibold leading-snug text-white sm:text-lg">{question}</p>
                </li>)}
              </ol>
            </div>
            <div className="mt-7 max-w-4xl space-y-3 border-l-2 border-[#d39266] pl-4 text-base leading-7 text-white/80 sm:pl-6 sm:text-lg">
              <p>At Aetheris, I do not rely on the same conventional methods everyone else uses.</p>
              <p>I study the person, the business, the market, and the relationships between them.</p>
              <p>I build technology around how you think and how your business operates.</p>
              <p className="font-semibold text-white">Rather than force your business to adapt to technology, I make technology adapt to your business.</p>
            </div>
            <div id="mindprint-demo" className="mt-7 rounded-2xl border border-[#d39266]/55 bg-[#d39266]/10 p-5 sm:p-7">
              <h2 className="max-w-4xl text-xl font-bold leading-snug text-white sm:text-3xl">Let me demonstrate what I can do with your own company in <span className="text-[#e6ad86]">three minutes or less.</span> Before you spend a dollar.</h2>
              <p className="mt-3 text-base font-semibold text-white">No commitment. Just evidence.</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <LiquidMetalButton href="#qualification-rules-heading" label="Request my free three-minute demo" ariaLabel="Request my free three-minute demo. Check the three qualification requirements." className="w-full sm:w-auto" icon={<ArrowDown size={16} aria-hidden="true" />} />
                <a href="https://businessforensics.tech" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#e6ad86] underline underline-offset-4 hover:text-white">Aetheris Technology | Business Forensics <ArrowRight size={15} aria-hidden="true" /></a>
              </div>
              <p className="mt-3 text-xs leading-5 text-white/65">Answer three qualification questions and request a demonstration with your company. No payment is required.</p>
              <p className="mt-2 text-xs leading-5 text-white/60">Mindprint uses documented information and reasoning patterns, not a biological brain scan.</p>
            </div>
          </div>
          <a href="#qualification-rules-heading" aria-label="See if you qualify. Go to the three qualification requirements." className="mp-proof-hero-media group relative mt-8 isolate block overflow-hidden rounded-[18px] border border-white/15 bg-[#10141c] shadow-[0_24px_80px_rgba(0,0,0,.48)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:rounded-[24px]">
            <img
              src="/mindprint-proof-hero.webp"
              alt="Joseph Toney introducing proof-first professional and competitive intelligence with a selective partner application."
              width={1125}
              height={625}
              fetchPriority="high"
              decoding="async"
              className="block h-auto w-full"
            />
            {allowHeroMotion && !heroVideoFailed && (
              <video
                ref={heroVideoRef}
                src="/mindprint-proof-hero.mp4"
                poster="/mindprint-proof-hero.webp"
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                aria-hidden="true"
                tabIndex={-1}
                onError={() => setHeroVideoFailed(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
            )}
          </a>
          <div className="mt-4 flex flex-col gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            <p className="text-sm leading-6 text-white/85">I sign NDAs with all clients. I’m not going to have you bother them. So here’s my portfolio with proof instead so you can research me and not waste your time.</p>
            <a href="https://josephtoneymsbaibm.com" target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-[#e6ad86] underline underline-offset-4 hover:text-white">View my portfolio <ArrowRight size={15} aria-hidden="true" /></a>
          </div>

        </section>

        <LovablePartnerSpotlight />
        <BrainCodeLookup />

        <section aria-labelledby="qualification-rules-heading" className="mp-glass-section border-b px-4 py-10 sm:px-6 md:px-8 md:py-14">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[.17em] text-[#dce8f7]">Rules to qualify first</p>
          <h2 id="qualification-rules-heading" className="mt-2 scroll-mt-28 max-w-4xl text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">Three requirements. No exceptions to the process.</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-white/70">I am looking for companies that have the resources, working systems and willingness to confront what is not working. Only a few are truly willing to pay the price for what it takes.</p>
          <QualificationCheck />
        </section>

        <section aria-labelledby="business-friction-heading" className="mp-glass-section border-b px-4 py-10 sm:px-6 md:px-8 md:py-14">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[.17em] text-[#dce8f7]">What is costing you business</p>
          <h2 id="business-friction-heading" className="mt-2 max-w-4xl text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">You keep losing. Here is why.</h2>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              { label: "Sales", headline: "You keep losing sales because your sales team doesn’t understand the person they’re selling to and how to get them quicker." },
              { label: "Leadership", headline: "You keep losing because your leaders don’t understand your competitors" },
              { label: "Marketing", headline: "Rookie mistakes keep happening because your marketing team doesn’t understand how they’ve hurt your brand online." },
            ].map((item, index) => <article key={item.label} className="mp-glass-card flex flex-col p-5 sm:p-6">
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#dce8f7]">{String(index + 1).padStart(2, "0")} / {item.label}</span>
              <h3 className="mt-4 text-lg font-semibold leading-snug text-white">{item.headline}</h3>
            </article>)}
          </div>
          <div className="mt-6 flex flex-col gap-4 rounded-xl border border-[#d39266]/40 bg-[#d39266]/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h3 className="text-xl font-semibold leading-snug text-white">I can find out why and tell you how to fix it.</h3>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">Evidence you can examine and verify, not another sales pitch.</p>
            </div>
            <LiquidMetalButton href="#qualification-rules-heading" label="Request my free three-minute demo" ariaLabel="Request my free three-minute demo. Check the three qualification requirements." />
          </div>
        </section>

        <HomepageBrain />
        <section aria-labelledby="public-examples-heading" className="mp-glass-section border-b px-4 pb-9 pt-8 sm:px-6 md:px-8 md:pb-12 md:pt-10">
          <div className="mb-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[#e6ad86]">Real intelligence. Two sides of the same decision.</p>
            <h2 id="public-examples-heading" className="ms-stencil-heading mt-2 text-2xl sm:text-3xl">See what I find about the business and the people behind it.</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-white/70">Start with the company: where revenue, processes and positioning may be leaking. Then see the person: how communication, decisions and professional patterns inform your approach. Open an example below.</p>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-[#e6ad86]/90">Research, not résumé optimization: review the sources, prepare more relevant sales conversations and challenge assumptions before making a business decision.</p>
          </div>
          <div className="relative mb-6 px-1 py-6 sm:px-4 sm:py-10">
            <div className="relative z-10 max-w-3xl">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[.2em] text-[#e6ad86]">Intelligence, connected.</p>
              <h3 className="mt-3 text-xl font-semibold leading-snug text-white sm:text-3xl">Know the company. Understand the decision-maker. Find the friction.</h3>
              <p className="mt-3 text-sm leading-6 text-white/75">Two different kinds of intelligence, one evidence-first view. Explore a real Golden Report and then open a Mindprint.</p>
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-[#0c1018]/65 p-3 backdrop-blur-md sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-[#e6ad86]">01 / Business intelligence</p>
                <h3 className="mt-1 text-xl font-semibold text-white sm:text-2xl">Golden Reports</h3>
                <p className="mt-1 text-xs leading-5 text-white/60">Four original, full-length forensic report PDFs. Tap a real cover to open the complete document.</p>
              </div>
              <span className="rounded-full border border-white/20 px-3 py-1 font-mono text-[10px] text-white/65">4 BOOKS</span>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-5">
              {goldenReportExamples.map((report) => <a
                key={report.id}
                href={"/golden-reports/" + report.id + ".pdf"}
                target="_blank"
                rel="noopener noreferrer"
                type="application/pdf"
                aria-label={"Open the original " + report.pages + "-page Golden Report PDF for " + report.name}
                className="group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#d39266]/25 bg-[#07080e]/75 p-3 shadow-[0_14px_35px_rgba(0,0,0,.45)] transition-all duration-300 hover:-translate-y-1 hover:border-[#d39266]/80 hover:shadow-[0_24px_55px_rgba(0,0,0,.65)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d39266] sm:p-4"
              >
                <div className="relative mx-auto w-full max-w-[235px]" style={{ perspective: "900px" }}>
                  <div className="relative aspect-[595/842] overflow-hidden rounded-[3px_8px_8px_3px] border border-[#a16d42]/70 bg-[#0d0e15] shadow-[9px_12px_22px_rgba(0,0,0,.65)] transition-transform duration-300 group-hover:rotate-y-0" style={{ transform: "rotateY(-5deg)" }}>
                    <img
                      src={"/golden-reports/" + report.id + "-cover.jpg"}
                      alt={"Original cover page of the Golden Report for " + report.name}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-[7%] border-r border-[#d39266]/35 bg-gradient-to-r from-black/80 via-black/20 to-transparent" />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/[.07] via-transparent to-black/10" />
                  </div>
                  <span className="absolute -bottom-2 right-2 rounded-md border border-[#d39266]/55 bg-[#07080e]/95 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#e6ad86]">{report.pages} PAGES</span>
                </div>
                <h4 className="mt-6 break-words text-sm font-semibold leading-5 text-white sm:text-base">{report.name}</h4>
                <p className="mt-1 text-xs leading-5 text-white/55">{report.sector}</p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[.08em] text-[#e6ad86]">Open original PDF</span>
                  <ArrowRight size={17} className="shrink-0 text-[#e6ad86] transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
                </div>
              </a>)}
            </div>
            <nav aria-label="Read Golden Report text previews" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs leading-6 text-[#e6ad86]">
              {goldenReportExamples.map(report => <Link key={report.id} to="/golden-preview/$slug" params={{ slug: report.id }} className="underline underline-offset-4">{report.name} — report preview</Link>)}
            </nav>
            <div className="my-6 flex items-center gap-3" aria-hidden="true"><span className="h-px flex-1 bg-white/15" /><span className="font-mono text-[10px] uppercase tracking-[.13em] text-[#e6ad86]">Company intelligence meets human intelligence</span><span className="h-px flex-1 bg-white/15" /></div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-[#e6ad86]">02 / People intelligence</p>
                <h3 className="mt-1 text-xl font-semibold text-white sm:text-2xl">Mindprint Dossiers</h3>
                <p className="mt-1 text-xs leading-5 text-white/60">Four real people. Explore their professional evidence and communication patterns.</p>
              </div>
              <span className="rounded-full border border-white/20 px-3 py-1 font-mono text-[10px] text-white/65">4 PEOPLE</span>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-5">
              {featuredReports.map((person: Parameters<typeof FeaturedReportCard>[0]["person"], index: number) => <FeaturedReportCard key={person.id} person={person} index={index} />)}
            </div>
            <p className="mt-4 text-xs leading-5 text-white/55">Golden Reports are public-site research examples with estimated, unverified financial scenarios. Mindprints interpret professional public sources and are not psychological diagnoses. These four public examples have permanent, vault-independent links. Original private share links still require owner approval; fresh research is available on request.</p>
          </div>
        </section>
        <section aria-labelledby="report-pricing-title" className="mp-glass-section border-b px-4 py-10 sm:px-6 md:px-8 md:py-14">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[.17em] text-[#dce8f7]">Intelligence packages</p>
          <h2 id="report-pricing-title" className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Know your business. Know your competition.</h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-white/70">Choose the intelligence you need. Business reports examine companies and their operating problems. Mindprint dossiers examine publicly supported professional patterns. Every finding should be checked against its evidence.</p>
          <div className="mt-7 grid gap-4 lg:grid-cols-2">
            <article className="mp-glass-card p-5 sm:p-6">
              <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#dce8f7]">Your business</div>
              <div className="mt-5 space-y-3">
                {[
                  { name: "Business Report", price: "$2,000" },
                  { name: "Mindprint Dossier", price: "$1,000" },
                  { name: "Both reports", price: "$1,500" },
                ].map(item => <div key={item.name} className="flex items-center justify-between gap-4 border-b border-white/10 py-3 last:border-0">
                  <span className="text-sm font-medium text-white">{item.name}</span>
                  <span className="shrink-0 font-mono text-xl font-semibold text-[#e6ad86]">{item.price}</span>
                </div>)}
              </div>
            </article>
            <article className="mp-glass-card p-5 sm:p-6">
              <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#dce8f7]">Your competitors</div>
              <div className="mt-5 space-y-3">
                {[
                  { name: "Competitors Report", price: "$2,500" },
                  { name: "Competitors Dossier", price: "$3,000" },
                  { name: "Both competitor reports", price: "$3,000" },
                ].map(item => <div key={item.name} className="flex items-center justify-between gap-4 border-b border-white/10 py-3 last:border-0">
                  <span className="text-sm font-medium text-white">{item.name}</span>
                  <span className="shrink-0 font-mono text-xl font-semibold text-[#e6ad86]">{item.price}</span>
                </div>)}
              </div>
            </article>
          </div>
          <div className="mt-4 flex flex-col gap-4 rounded-xl border border-[#d39266]/60 bg-[#d39266]/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-[.17em] text-[#e6ad86]">Complete intelligence package</p>
              <h3 className="mt-2 text-xl font-semibold text-white sm:text-2xl">Both of your reports + 2 competitor reports</h3>
              <p className="mt-2 text-sm text-white/70">Choose any competitor for each of the two additional reports.</p>
            </div>
            <div className="shrink-0 font-mono text-3xl font-bold text-white sm:text-4xl">$5,000</div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <LiquidMetalButton href="#qualification-rules-heading" label="Request my free three-minute demo" ariaLabel="Request my free three-minute demo. Check the three qualification requirements." />
            <span className="text-xs text-white/55">Package prices as listed. Confirm scope and deliverables before purchase.</span>
          </div>
        </section>
      </main>
      <footer aria-label="Owner and professional links" className="mp-glass-footer relative z-10 border-t px-4 py-8 text-white sm:px-6 md:py-10">
        <div className="mx-auto flex max-w-[1240px] flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[#dce8f7]">Owner</p>
            <p className="mt-2 text-xl font-semibold leading-snug text-white sm:text-2xl">Joseph Toney</p>
            <p className="mt-1 text-sm font-semibold leading-6 text-[#dce8f7]">Business Strategist for $5–$25 Million Companies</p>
            <p className="mt-1 text-sm leading-6 text-white/75">AI Systems Architect</p>
            <p className="mt-2 text-sm leading-6 text-white/65">MS, BA, IBM AI Coding Certified</p>
            <div className="mt-4 flex flex-col items-start gap-2 text-sm">
              <a href="https://www.linkedin.com/in/thejosephtoney" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-[#e6ad86] underline underline-offset-4 hover:text-white">LinkedIn · Joseph Toney</a>
              <a href="mailto:aetheris.technology@outlook.com" className="inline-flex min-h-10 max-w-full items-center break-all text-[#e6ad86] underline underline-offset-4 hover:text-white">aetheris.technology@outlook.com</a>
            </div>
          </div>
          <nav aria-label="Joseph Toney professional websites" className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Ask Intros", url: "https://askintros.vip/" },
              { label: "Obsidian Vibe", url: "https://obsidianvibe.live/" },
              { label: "Aetheris Technology", url: "https://aetheris.technology/" },
              { label: "LinkedIn", url: "https://www.linkedin.com/in/thejosephtoney" },
            ].map(link => <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer"
              className="mp-glass-action inline-flex min-h-11 items-center justify-start px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wide focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {link.label} <ArrowRight size={14} className="ml-2" aria-hidden="true" />
            </a>)}
          </nav>
        </div>
        <aside aria-label="Lovable referral offer" className="mx-auto mt-6 flex max-w-[1240px] flex-col gap-3 rounded-xl border border-[#d39266]/30 bg-white/[.035] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">New to Lovable? Get 10 bonus build and chat credits.</p>
            <p className="mt-1 text-xs leading-5 text-white/65">Eligible first-time Lovable signups through our referral link. Aetheris may earn referral rewards. <a href="https://docs.lovable.dev/introduction/referral-program" target="_blank" rel="noopener noreferrer" className="text-[#e6ad86] underline underline-offset-4 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e6ad86]">Referral terms and limits</a> apply.</p>
          </div>
          <a href="https://lovable.dev/invite/NRXRILN" target="_blank" rel="noopener noreferrer sponsored" className="mp-glass-action inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wide focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto">Claim Lovable credits <ArrowRight size={14} aria-hidden="true" /></a>
        </aside>
        <nav aria-label="Mindprint information" className="mx-auto mt-8 flex max-w-[1240px] flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-5 text-sm text-[#e6ad86]">
          <Link to="/how-it-works" className="underline underline-offset-4">How Mindprint works</Link>
          <Link to="/methodology" className="underline underline-offset-4">Research methodology</Link>
          <Link to="/privacy" className="underline underline-offset-4">Privacy &amp; data handling</Link>
          <Link to="/purchase-info" className="underline underline-offset-4">Packages &amp; purchase information</Link>
        </nav>
        <div className="mx-auto mt-8 max-w-[1240px] border-t border-white/15 pt-7">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[#e6ad86]">Background & qualifications</p>
              <h2 className="mt-2 text-lg font-semibold text-white sm:text-xl">Education, certifications & experience</h2>
            </div>
            <p className="text-xs text-white/50">Professional credentials as provided by Joseph Toney</p>
          </div>
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {[
              { heading: "Education & academic training", items: [
                "Master’s of Science (Business)",
                "Bachelor’s of Psychology",
                "Write & Cite Training Module and Competency Exam (APA)",
                "BMAL 590 Academic Leveling Course (15 Modules, 8 Weeks)",
              ] },
              { heading: "AI, software & cloud", items: [
                "IBM MQ Developer",
                "IBM Istio Cloud Kubernetes Service",
                "AI Coding & Marketing Semrush Certification",
                "Gemini 3 AI Synthesis Certification",
                "Harvard AI Python Certification",
                "Lovable 5 Diamond Coder Certification",
                "Gamma Software Top 10% Ranked",
              ] },
              { heading: "Research, marketing & professional", items: [
                "CITI Biomedical & Health Science Researcher Certification",
                "Google Analytics Individual Certification",
                "Digital Academy Marketing & Analytics Certification",
                "HubSpot Inbound Marketing Certification",
                "National Academy of Sports Medicine Personal Trainer Certification",
                "United States Marine, Retired",
              ] },
            ].map(group => <section key={group.heading} className="min-w-0 rounded-xl border border-white/10 bg-white/[.035] p-4 sm:p-5">
              <h3 className="border-b border-white/10 pb-3 text-sm font-semibold text-[#e6ad86]">{group.heading}</h3>
              <ul className="mt-3 space-y-2.5">{group.items.map(item => <li key={item} className="flex gap-2 text-xs leading-5 text-white/75 sm:text-sm">
                <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#d39266]"/>
                <span>{item}</span>
              </li>)}</ul>
            </section>)}
          </div>
        </div>
      </footer>
      <HalftoneWordmarkFooter wordmark="mindprint" label="MINDPRINT / AETHERIS" meta="Evidence first · No pitch · Just proof" preset="night" palette={{background:"#07090e",ink:"#eadfd2",warm:"#e6ad86"}} dotGap={5.5} radius={72} crop={0.18} grain={0.26} height="clamp(340px,39vw,510px)" className="relative z-10 border-t border-[#d39266]/30"/>
    </div>
  );
}

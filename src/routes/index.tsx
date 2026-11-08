import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ChevronDown } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { PublicScanFunnel } from "@/components/mp/public-scan-funnel";
import { HomepageBrain } from "@/components/mp/homepage-brain";
import { PUBLIC_ORIGIN, homepageStructuredData, jsonLd } from "@/lib/mindprint/public-seo";
import { getHomepageMindprintShowcase } from "@/lib/mindprint/report-share.functions";

export const Route = createFileRoute("/")({
  loader: async () => ({ mindprints: await getHomepageMindprintShowcase() }),
  head: () => ({
    meta: [
      { title: "Mindprint by Aetheris | Business Strategist for $5M–$25M Companies" },
      { name: "description", content: "Most businesses think they know their competition. Map the person, the employer, and up to three source-backed market competitors. We evaluate serious partners. Proof first." },
      { property: "og:title", content: "Mindprint by Aetheris | No Pitch. Just Proof." },
      { property: "og:description", content: "Proof first. Source-linked competitive intelligence. Qualified decision-makers only. Partnership only if the evidence earns it." },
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

function FeaturedReportCard({ person, index }: {
  person: { id: string; url: string; name: string; headline: string; photoUrl: string; fallbackPhotoUrl: string; portraitSources: string[]; isSharedReport: boolean };
  index: number;
}) {
  const [imageIndex, setImageIndex] = useState(0);
  const images = person.portraitSources?.length ? person.portraitSources : [person.photoUrl, person.fallbackPhotoUrl].filter(Boolean);
  return <a href={person.url} rel="noreferrer" aria-label={(person.isSharedReport ? "Read the shared Mindprint Intel report for " : "View public Mindprint example for ") + person.name}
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
    <div className="mp-glass-site min-h-screen text-white">
      <header className="mp-glass-header sticky top-0 z-40 border-b backdrop-blur-md">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-2 px-3 py-3 md:gap-5 md:px-5">
          <Logo />
          <details ref={navigationRef} className="group relative ml-auto">
            <summary className="ms-action flex cursor-pointer list-none items-center gap-2 px-3 font-mono text-[10px] uppercase tracking-[.12em] text-fg-muted hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d39266] [&::-webkit-details-marker]:hidden">
              Explore <ChevronDown size={14} aria-hidden="true" className="transition-transform group-open:rotate-180" />
            </summary>
            <nav aria-label="Explore Mindprint" className="mp-glass-nav absolute right-0 top-full z-50 mt-2 w-[min(240px,85vw)] p-1 font-mono text-[11px] uppercase tracking-[.11em]">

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

      <main className="mx-auto max-w-[1240px]">
        <section aria-label="Free proof offer" className="mp-proof-hero px-3 pt-5 pb-8 sm:px-6 sm:pt-8 md:px-8 md:pt-10">
          <h1 className="sr-only">Most companies think they know their competition. Few have mapped it. Mindprint is selecting serious partners for proof-first competitive intelligence.</h1>
          <a href="#try-mindprint" aria-label="Start with free proof. Go to the Mindprint scan form." className="mp-proof-hero-media group relative isolate block overflow-hidden rounded-[18px] border border-white/15 bg-[#10141c] shadow-[0_24px_80px_rgba(0,0,0,.48)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:rounded-[24px]">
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
          <div className="mt-6 max-w-5xl border-l-4 border-[#d39266] pl-5 sm:pl-7">
            <p className="font-mono text-xs font-bold uppercase tracking-[.18em] text-[#dce8f7]">Business Strategist for $5–$25 Million Companies</p>
            <p className="mt-2 text-sm font-medium text-white/80">I sell solutions, not a service.</p>
            <h2 className="mt-3 text-2xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
              I can find why your company is bleeding, your leads aren't converting, and your systems aren't producing.
            </h2>
            <p className="mt-4 max-w-4xl text-lg font-medium leading-8 text-white/90 sm:text-2xl sm:leading-9">
              I can show you why, how to fix it, save you money to cover my cost and increase your productivity by 50% in the first week.
            </p>
            <p className="mt-4 font-display text-2xl font-bold tracking-tight text-[#e6ad86] sm:text-3xl">Guaranteed.</p>
            <p className="mt-3 max-w-4xl text-xs leading-5 text-white/60">The 50% productivity improvement and fee-offset promise are proposed performance targets, not independently verified results. Any binding guarantee requires an agreed baseline, measurement method, scope and written terms.</p>
          </div>
          <div className="mt-5 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <a href="#try-mindprint" className="mp-glass-primary inline-flex min-h-12 w-full items-center justify-center gap-2 px-6 py-3 font-mono text-xs font-bold uppercase tracking-wide sm:w-auto">
              See if you qualify <ArrowDown size={16} aria-hidden="true" />
            </a>
            <p className="max-w-lg text-sm leading-6 text-white/75">Most companies can name their competition. Few can show where the advantage actually sits. We are evaluating companies ready to act, not collecting demo requests.</p>
          </div>
        </section>

        <section aria-labelledby="qualification-rules-heading" className="mp-glass-section border-b px-4 py-10 sm:px-6 md:px-8 md:py-14">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[.17em] text-[#dce8f7]">Rules to qualify first</p>
          <h2 id="qualification-rules-heading" className="mt-2 max-w-4xl text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">Three requirements. No exceptions to the process.</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-white/70">I am looking for companies that have the resources, working systems and willingness to confront what is not working.</p>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              { number: "01", title: "$5M to $25M in revenue", description: "A company that can write the checks and act on what we find." },
              { number: "02", title: "Active CRM, sales and marketing", description: "You have a CRM and active sales and marketing operations. There must be a real system to investigate." },
              { number: "03", title: "Trust issues with agencies and consultants", description: "You are tired of promises without evidence and want to verify the findings yourself." },
            ].map(item => <article key={item.number} className="mp-glass-card flex h-full flex-col p-5 sm:p-6">
              <span className="font-mono text-xs font-bold tracking-widest text-[#e6ad86]">REQUIREMENT / {item.number}</span>
              <h3 className="mt-4 text-lg font-semibold leading-snug text-white">{item.title}</h3>
              <p className="mt-3 text-sm leading-6 text-white/70">{item.description}</p>
            </article>)}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <a href="#try-mindprint" className="mp-glass-primary inline-flex min-h-11 items-center justify-center gap-2 px-5 py-3 font-mono text-xs font-bold uppercase tracking-wide">I qualify. Show me the reports <ArrowRight size={15} aria-hidden="true" /></a>
            <p className="max-w-lg text-xs leading-5 text-white/55">One free look at the report previews before deciding on a paid intelligence package.</p>
          </div>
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
            <a href="#try-mindprint" className="mp-glass-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-2 px-5 py-3 font-mono text-xs font-bold uppercase tracking-wide">See the evidence <ArrowRight size={15} aria-hidden="true" /></a>
          </div>
        </section>

        <section aria-labelledby="proof-steps-heading" className="mp-glass-section border-b px-4 py-9 sm:px-6 md:px-8 md:py-14">
          <div className="mb-6">
            <p className="mp-glass-eyebrow font-mono text-[11px] font-semibold uppercase tracking-[.17em]">How it works</p>
            <h2 id="proof-steps-heading" className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Not every company is the right partner.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-white/65">Mindprint maps people, companies and source-backed competitors. We show the evidence. You verify it. We discuss a partnership only when there is a decision-maker ready to turn useful findings into action.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <article className="mp-glass-card flex h-full flex-col p-5 sm:p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#dce8f7]">01 / Intelligence</p>
              <h3 className="mt-4 text-xl font-semibold text-white">See what your competitors are doing.</h3>
              <p className="mt-3 text-sm leading-7 text-white/75">We start with the person and their organization, then search for up to three competing businesses with publicly attributable evidence. No invented findings or inflated accuracy claims.</p>
            </article>
            <article className="mp-glass-card flex h-full flex-col p-5 sm:p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#dce8f7]">02 / Verification</p>
              <h3 className="mt-4 text-xl font-semibold text-white">Challenge the intelligence.</h3>
              <p className="mt-3 text-sm leading-7 text-white/75">We show where the public record points to potential differences in positioning, decisions and market focus. You verify what holds up against the reality of your business. If it does not earn your attention, we stop.</p>
            </article>
            <article className="mp-glass-card flex h-full flex-col p-5 sm:p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#dce8f7]">03 / Qualification</p>
              <h3 className="mt-4 text-xl font-semibold text-white">Show us you can act.</h3>
              <p className="mt-3 text-sm leading-7 text-white/75">We are interested in serious operators with decision authority, a problem worth solving and the ability to implement. We select partners based on fit, not the volume of demo requests.</p>
            </article>
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <a href="#public-examples-heading" className="mp-glass-action inline-flex min-h-11 items-center gap-2 px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wide">Review real Mindprints <ArrowRight size={15} aria-hidden="true" /></a>
            <p className="text-xs leading-6 text-white/55">Evidence over hype. Any competitive gaps or performance claims require verification.</p>
          </div>
        </section>
        <HomepageBrain />
        <section aria-labelledby="public-examples-heading" className="mp-glass-section border-b px-4 py-10 sm:px-6 md:px-8 md:py-14">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[.18em] text-[#dce8f7]">You verify the intelligence</p>
              <h2 id="public-examples-heading" className="ms-stencil-heading mt-2 text-2xl sm:text-3xl">See the Proof: Real Mindprints</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">Explore four named Mindprints and their public sources. When a shared Intel report is unavailable, the original public-source example remains accessible. No login required.</p>
            </div>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-white/55">4 featured examples</span>
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            {featuredReports.map((person: Parameters<typeof FeaturedReportCard>[0]["person"], index: number) => <FeaturedReportCard key={person.id} person={person} index={index} />)}
          </div>
          <p className="mt-4 text-xs leading-5 text-white/55">These are public-source professional interpretations, not psychological diagnoses. Shared Intel reports are displayed only while their owner-approved links remain valid.</p>
        </section>
        <section aria-label="One-time free report preview" className="mp-glass-section border-b px-4 py-8 sm:px-6 md:px-8">
          <div className="flex flex-col gap-4 rounded-xl border border-[#d39266]/60 bg-[#d39266]/10 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="max-w-3xl">
              <p className="font-mono text-xs font-bold uppercase tracking-[.16em] text-[#e6ad86]">One-time free look</p>
              <h2 className="mt-2 text-2xl font-semibold leading-tight text-white sm:text-3xl">I’ll show you the reports for free. One time.</h2>
              <p className="mt-3 text-sm leading-6 text-white/75">See what the intelligence can reveal before you pay. Review the evidence, then decide whether you want the full reports.</p>
            </div>
            <a href="#try-mindprint" className="mp-glass-primary inline-flex min-h-12 shrink-0 items-center justify-center gap-2 px-5 py-3 font-mono text-xs font-bold uppercase tracking-wide">See my free preview <ArrowRight size={15} aria-hidden="true" /></a>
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
            <a href="#try-mindprint" className="mp-glass-primary inline-flex min-h-11 items-center gap-2 px-5 py-3 font-mono text-xs font-bold uppercase tracking-wide">Start with proof <ArrowRight size={15}/></a>
            <span className="text-xs text-white/55">Package prices as listed. Confirm scope and deliverables before purchase.</span>
          </div>
        </section>
        <PublicScanFunnel />
      </main>
      <footer aria-label="Owner and professional links" className="mp-glass-footer border-t px-4 py-8 text-white sm:px-6 md:py-10">
        <div className="mx-auto flex max-w-[1240px] flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[#dce8f7]">Owner</p>
            <p className="mt-2 text-xl font-semibold leading-snug text-white sm:text-2xl">Joseph Toney</p>
            <p className="mt-1 text-sm font-semibold leading-6 text-[#dce8f7]">Business Strategist for $5–$25 Million Companies</p>
            <p className="mt-1 text-sm leading-6 text-white/75">AI Systems Architect</p>
            <p className="mt-2 text-sm leading-6 text-white/65">MS, BA, IBM AI Coding Certified</p>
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
      </footer>
    </div>
  );
}

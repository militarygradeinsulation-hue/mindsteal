import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { ArrowDown, ArrowRight, ChevronDown } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { PublicScanFunnel } from "@/components/mp/public-scan-funnel";
import { HomepageBrain } from "@/components/mp/homepage-brain";
import { PackageCheckout } from "@/components/mp/package-checkout";
import { PUBLIC_ORIGIN, homepageStructuredData, jsonLd } from "@/lib/mindprint/public-seo";
import { getHomepageMindprintShowcase } from "@/lib/mindprint/report-share.functions";
import { getHomepageGoldenShowcase } from "@/lib/mindprint/golden-showcase.functions";

export const Route = createFileRoute("/")({
  loader: async () => { const [mindprints,goldenReports]=await Promise.all([getHomepageMindprintShowcase(),getHomepageGoldenShowcase()]); return {mindprints,goldenReports}; },
  head: () => ({
    meta: [
      { title: "Mindprint by Aetheris | No Pitch. Just Proof." },
      { name: "description", content: "I will show you what is broken in your business, prove the evidence, and map a free approach to three target companies. Explore real Mindprints, company reports and the free intake." },
      { property: "og:title", content: "Mindprint by Aetheris | No Pitch. Just Proof." },
      { property: "og:description", content: "Proof first. Three target accounts next. Partnership only if it works. See the evidence before any pitch." },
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
  const navigationRef = useRef<HTMLDetailsElement>(null);

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="sticky top-0 z-40 border-b border-[color:var(--accent-border)] bg-black/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-2 px-3 py-3 md:gap-5 md:px-5">
          <Logo />
          <details ref={navigationRef} className="group relative ml-auto">
            <summary className="ms-action flex cursor-pointer list-none items-center gap-2 px-3 font-mono text-[10px] uppercase tracking-[.12em] text-fg-muted hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d39266] [&::-webkit-details-marker]:hidden">
              Explore <ChevronDown size={14} aria-hidden="true" className="transition-transform group-open:rotate-180" />
            </summary>
            <nav aria-label="Explore Mindprint" className="absolute right-0 top-full z-50 mt-2 w-[min(240px,85vw)] border border-[color:var(--accent-border)] bg-[#0a0a0a] p-1 font-mono text-[11px] uppercase tracking-[.11em] shadow-2xl">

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

      <main className="mx-auto max-w-[1240px]">
        <section aria-label="Proof first business intelligence offer" className="border-b border-[#8b5026] bg-[#130e0b] px-4 py-9 sm:px-6 sm:py-12 md:px-8 md:py-14">
          <div className="max-w-5xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[.17em] text-[#e1a16f]">Mindprint by Aetheris · Proof first</p>
            <h1 className="ms-stencil-heading mt-5 max-w-4xl text-[clamp(32px,5.3vw,66px)] leading-[1.06] text-white">
              I’ll show you what’s broken.
              <span className="mt-2 block text-[#e1a16f]">Then I’ll show you how to win.</span>
            </h1>
            <p className="mt-6 max-w-3xl text-base leading-8 text-white/80 sm:text-lg">
              I’ll show you where your business is breaking down and prove I understand how you think. You verify the evidence. If you’re not blown away, we stop right there.
            </p>
          </div>
          <div className="mt-9 grid gap-3 md:grid-cols-3">
            <article className="flex h-full flex-col border border-[#63422d] bg-[#0b0a09] p-5 sm:p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#e1a16f]">01 / Proof</p>
              <h2 className="mt-4 text-xl font-semibold text-white">I prove it first.</h2>
              <p className="mt-3 text-sm leading-7 text-white/75">I show you the business friction and decision patterns the evidence supports. You check my work. Not impressed? We stop.</p>
            </article>
            <article className="flex h-full flex-col border border-[#63422d] bg-[#0b0a09] p-5 sm:p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#e1a16f]">02 / Three prospects</p>
              <h2 className="mt-4 text-xl font-semibold text-white">Give me three companies.</h2>
              <p className="mt-3 text-sm leading-7 text-white/75">Name three companies you want to land. I’ll show you how I’d get in front of the right people using intelligence your competitors may be missing. Free.</p>
            </article>
            <article className="flex h-full flex-col border border-[#63422d] bg-[#0b0a09] p-5 sm:p-6">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#e1a16f]">03 / Partnership</p>
              <h2 className="mt-4 text-xl font-semibold text-white">Then we talk business.</h2>
              <p className="mt-3 text-sm leading-7 text-white/75">If the intelligence works, we discuss a partnership. Any money-back guarantee goes in the agreement, in writing.</p>
            </article>
          </div>
          <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <a href="#try-mindprint"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 border border-[#e1a16f] bg-[#e1a16f] px-6 py-3 text-center font-mono text-xs font-bold uppercase tracking-wide text-black transition-colors hover:bg-[#f3be8e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto">
              Start with free proof <ArrowDown size={16} aria-hidden="true" />
            </a>
            <a href="#public-examples-heading"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 border border-[#8b5026] px-6 py-3 text-center font-mono text-xs font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#312117] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto">
              See the evidence <ArrowRight size={16} aria-hidden="true" />
            </a>
            <p className="font-mono text-xs font-bold uppercase tracking-[.13em] text-[#e1a16f]">No pitch. Just proof.</p>
          </div>
          <p className="mt-5 max-w-3xl text-xs leading-6 text-white/55">Start with your business and professional details below. The three target companies come after you’ve seen the first proof. Findings are evidence-based interpretations, not private mind reading or guaranteed sales outcomes.</p>
        </section>
        <HomepageBrain />
        <section aria-labelledby="public-examples-heading" className="border-b border-[color:var(--accent-border)] bg-[#0c0b0a] px-4 py-6 sm:px-6 md:px-8 md:py-9">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[.18em] text-[#e1a16f]">You verify the intelligence</p>
              <h2 id="public-examples-heading" className="ms-stencil-heading mt-2 text-2xl sm:text-3xl">See the Proof: Real Mindprints</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">Open the shared reports. Examine how each person communicates and makes decisions, check the sources, and see where the evidence stops. Four examples, no login or view limit.</p>
            </div>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-white/55">4 reports · Unlimited viewing</span>
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            {featuredReports.map((person: Parameters<typeof FeaturedReportCard>[0]["person"], index: number) => <FeaturedReportCard key={person.id} person={person} index={index} />)}
          </div>
          <p className="mt-4 text-xs leading-5 text-white/55">These shared reports contain evidence-based professional interpretations, not psychological diagnoses. Report owners may revoke a link at any time.</p>
        </section>
              <section aria-labelledby="golden-examples-heading" className="border-b border-[color:var(--accent-border)] bg-[#0b0b0b] px-4 py-7 sm:px-8 md:py-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div><p className="font-mono text-[10px] uppercase tracking-[.18em] text-[#e1a16f]">Business friction / Golden Reports</p>
              <h2 id="golden-examples-heading" className="ms-stencil-heading mt-2 text-2xl sm:text-3xl">See the Business Forensics</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">See how I investigate operations, decisions and where value may be slipping away. Check the evidence in reports approved for public viewing.</p>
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
        <PublicScanFunnel />
        <PackageCheckout />
      </main>


    </div>
  );
}

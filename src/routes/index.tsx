import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { ArrowDown, ArrowRight, ChevronDown } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { PublicScanFunnel } from "@/components/mp/public-scan-funnel";
import { PackageCheckout } from "@/components/mp/package-checkout";
import { HomepageBrain } from "@/components/mp/homepage-brain";
import { boundedShowcase } from "@/lib/mindprint/bounded-showcase";
import { PUBLIC_ORIGIN, homepageStructuredData, jsonLd } from "@/lib/mindprint/public-seo";
import { getHomepageMindprintShowcase } from "@/lib/mindprint/report-share.functions";
import { getHomepageGoldenShowcase } from "@/lib/mindprint/golden-showcase.functions";

export const Route = createFileRoute("/")({
  loader: async () => { const [mindprints,goldenReports]=await Promise.all([boundedShowcase(getHomepageMindprintShowcase()),boundedShowcase(getHomepageGoldenShowcase())]); return {mindprints,goldenReports}; },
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
          <Link to="/overview" className="ms-action shrink-0 px-2 md:px-4">
            <span className="sm:hidden">Workspace</span>
            <span className="hidden sm:inline">Existing workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] border-x border-[color:var(--accent-border)]">
        <HomepageBrain />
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
        <Link to="/council" className="flex min-w-0 items-center justify-between gap-3 border-b border-[color:var(--accent-border)] bg-[#17110d] px-4 py-4 text-white hover:bg-[#24180f] md:px-8">
          <span className="min-w-0"><span className="block font-semibold text-[#e2a277]">Intelligence Council</span><span className="mt-1 block text-xs text-white/75">Brainstorm with up to five perspectives. Open your private workspace.</span></span>
          <ArrowRight size={20} className="shrink-0 text-[#e2a277]" aria-hidden="true" />
        </Link>
        <PublicScanFunnel />
      </main>


    </div>
  );
}

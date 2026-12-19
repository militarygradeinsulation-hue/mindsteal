import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ExternalLink, ShieldCheck } from "lucide-react";
import { getPublicExample } from "@/lib/mindprint/public-examples";
import { readPublicExampleMindprint, type PublicExampleReport } from "@/lib/mindprint/public-example-report.functions";
import { useEffect, useState } from "react";
import { SharedIntelReport } from "./reports.$id";

// Canonical originating portfolio. A fixed URL avoids an open redirect.
const BUSINESS_LEAKS_HOME = "https://every-business-leaks.lovable.app/";

export const Route = createFileRoute("/examples/$slug")({
  loader: async ({ params }) => {
    const person = getPublicExample(params.slug);
    if (!person) return null;
    // Return the published source-backed editorial example immediately.
    // No private vault access or paid provider call occurs on navigation.
    // Visitors may explicitly request the live research report afterwards.
    return { person };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? loaderData.person.name + " | Public Mindprint Intel Report" : "Public Mindprint unavailable" },
      { name: "description", content: "Evidence-backed public-source Mindprint generated through the full report analysis pipeline. See sources, coverage and limitations." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PublicExampleReportPage,
});

function PublicExampleReportPage() {
  const loaded = Route.useLoaderData();
  if (!loaded) return <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-black px-5 text-white">
    <h1 className="text-2xl font-semibold">Report unavailable</h1>
    <Link to="/" className="border border-[#c58d60] px-5 py-3 text-sm text-[#e1a16f]">Back to Mindprint</Link>
    <a href={BUSINESS_LEAKS_HOME} className="border border-[#c58d60] px-5 py-3 text-sm text-[#e1a16f]">← Back to Business Leaks Home</a>
  </main>;
  const { person } = loaded;
  return <PublicExampleContent key={person.slug} person={person} />;
}

function PublicExampleContent({ person }: { person: NonNullable<ReturnType<typeof getPublicExample>> }) {
  const [result, setResult] = useState<PublicExampleReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [researchError, setResearchError] = useState(false);

  useEffect(() => {
    setResult(null);
    setLoading(false);
    setAttempted(false);
    setResearchError(false);
  }, [person.slug]);

  const loadLiveResearch = async () => {
    if (loading) return;
    setLoading(true);
    setResearchError(false);
    try {
      const next = await readPublicExampleMindprint({ data: {
        slug: person.slug as "alex-hormozi" | "codie-sanchez" | "gary-vaynerchuk" | "justin-welsh",
      } });
      setResult(next);
    } catch {
      setResult(null);
      setResearchError(true);
    } finally {
      setAttempted(true);
      setLoading(false);
    }
  };

  const fullReportReady = !!result && result.retrieved > 0 && result.report.evidenceCount > 0;
  return <main className="min-h-screen bg-black text-white">
    <header className="no-print border-b border-[#493224] bg-[#090909] px-4 py-4 sm:px-8">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-wider text-white hover:text-[#e1a16f]"><ArrowLeft size={16}/> Mindprint</Link>
        <div className="flex flex-wrap items-center gap-2">
          <a href={BUSINESS_LEAKS_HOME} aria-label="Back to Business Leaks website home" className="inline-flex min-h-11 items-center gap-2 border border-[#e1a16f] px-4 py-2 font-mono text-xs font-semibold uppercase text-[#e1a16f] hover:bg-[#23180f]"><ArrowLeft size={16}/> Back to Business Leaks Home</a>
          <a href="https://aetheris.technology/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 border border-[#e1a16f] bg-[#e1a16f] px-4 py-2 text-xs font-semibold uppercase text-black">How I can help your company <ExternalLink size={14}/></a>
        </div>
      </div>
    </header>
    <section className="no-print mx-auto max-w-5xl px-4 pt-6">
      <div className="border border-[#63422d] bg-[#17100c] p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck size={20} className="mt-1 shrink-0 text-[#e1a16f]"/>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[#e1a16f]">Permanent public example · No login · No expiring share token</p>
            <h1 className="mt-2 text-xl font-semibold">{person.name}</h1>
            <p className="mt-2 text-sm text-white/75">{person.introduction}</p>
            <p className="mt-3 text-xs text-white/65">This fixed public example opens without contacting a private report vault or running a new scan. Live research is optional and uses the regular Mindprint engine with cited source evidence.</p>
            <button type="button" onClick={() => void loadLiveResearch()} disabled={loading}
              className="mt-5 inline-flex min-h-11 items-center justify-center border border-[#e1a16f] bg-[#e1a16f] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wide text-black hover:bg-[#f3be8e] disabled:cursor-wait disabled:opacity-60">
              {loading ? "Researching public sources…" : attempted ? "Refresh live Intel report" : "Load live Intel report"}
            </button>
            {attempted && <p role="status" className="mt-3 text-xs text-white/70">
              {fullReportReady ? "Full sourced report available below." : researchError ? "Live research is temporarily unavailable. The cited public example below remains accessible." : "Not enough readable, attributable evidence was retrieved for a full report. The public example below remains accessible."}
            </p>}
          </div>
        </div>
      </div>
    </section>
    {fullReportReady && result && (
      <SharedIntelReport report={result.report} mp={result.mp} format="intel"/>
    )}
    <section className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <div className="border border-[#734a2e] bg-[#11100f] p-5 sm:p-7">
        <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[#e1a16f]">Saved public example / Always available</p>
        <h2 className="mt-2 text-2xl font-semibold">Published professional overview</h2>
        <p className="mt-3 text-sm leading-7 text-white/75">{person.headline}</p>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[.12em] text-[#e1a16f]">Public-source review updated {person.reviewedOn}</p>
        <h3 className="mt-6 text-lg font-semibold">Documented career context</h3>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-white/75">
          {person.experience.map(item => <li key={item}>{item}</li>)}
        </ul>
        {person.education.length > 0 && <>
          <h3 className="mt-6 text-lg font-semibold">Published education</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-white/75">
            {person.education.map(item => <li key={item}>{item}</li>)}
          </ul>
        </>}
        <h3 className="mt-7 text-lg font-semibold">Six research lenses</h3>
        <p className="mt-2 text-xs leading-5 text-white/55">Editorial observations based on the cited public professional record. These are not private psychological measurements or new live findings.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {person.lenses.map(item => <article key={item.lens} className="border border-[#4d3629] bg-[#0b0b0b] p-4">
            <h4 className="text-sm font-semibold text-[#e1a16f]">{item.lens}</h4>
            <p className="mt-2 text-sm leading-6 text-white/80">{item.observation}</p>
            <p className="mt-2 text-xs text-white/50">Evidence: {item.evidence}</p>
          </article>)}
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-5xl px-4 pb-12">
      <div className="border border-[#503626] bg-[#0e0e0e] p-5 sm:p-7">
        <h2 className="text-xl font-semibold">Research coverage and source verification</h2>
        <p className="mt-3 text-sm leading-6 text-white/70">These are selected public research sources, not a connected LinkedIn account. Unavailable pages and missing details remain unverified; the report is not a psychological test, private assessment or endorsement.</p>
        <ul className="mt-5 space-y-3">
          {person.sources.map((item: NonNullable<ReturnType<typeof getPublicExample>>["sources"][number]) => <li key={item.url}><a className="flex min-h-11 items-center justify-between gap-3 border border-[#61402a] px-4 py-3 text-sm text-[#e1a16f] hover:bg-[#211810]" href={item.url} target="_blank" rel="noopener noreferrer"><span className="break-words">{item.label}</span><ExternalLink size={16} className="shrink-0"/></a></li>)}
        </ul>
        {result?.limitations.map((item: string) => <p key={item} className="mt-3 text-xs leading-5 text-white/60">{item}</p>)}
        <div className="no-print mt-7 flex flex-col gap-3 sm:flex-row">
          <Link to="/" hash="try-mindprint" className="inline-flex min-h-12 items-center justify-center gap-2 bg-[#e1a16f] px-5 py-3 text-center font-mono text-xs font-semibold uppercase text-black">Create your Mindprint <ArrowRight size={16}/></Link>
          <a href="https://aetheris.technology/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 border border-[#e1a16f] px-5 py-3 text-center font-mono text-xs font-semibold uppercase text-white">Explore Aetheris <ExternalLink size={16}/></a>
          <a href={BUSINESS_LEAKS_HOME} className="inline-flex min-h-12 items-center justify-center gap-2 border border-[#e1a16f] px-5 py-3 text-center font-mono text-xs font-semibold uppercase text-white"><ArrowLeft size={16}/> Back to Business Leaks Home</a>
        </div>
      </div>
    </section>
  </main>;
}

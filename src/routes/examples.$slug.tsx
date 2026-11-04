import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ExternalLink, ShieldCheck } from "lucide-react";
import { getPublicExample } from "@/lib/mindprint/public-examples";
import { readPublicExampleMindprint } from "@/lib/mindprint/public-example-report.functions";
import { SharedIntelReport } from "./reports.$id";

export const Route = createFileRoute("/examples/$slug")({
  loader: async ({ params }) => {
    const person = getPublicExample(params.slug);
    if (!person) return null;
    const result = await readPublicExampleMindprint({ data: { slug: person.slug as "alex-hormozi" | "codie-sanchez" | "gary-vaynerchuk" | "justin-welsh" } });
    return { person, result };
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
  </main>;
  const { person, result } = loaded;
  return <main className="min-h-screen bg-black text-white">
    <header className="no-print border-b border-[#493224] bg-[#090909] px-4 py-4 sm:px-8">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-wider text-white hover:text-[#e1a16f]"><ArrowLeft size={16}/> Mindprint</Link>
        <a href="https://aetheris.technology/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 border border-[#e1a16f] bg-[#e1a16f] px-4 py-2 text-xs font-semibold uppercase text-black">How I can help your company <ExternalLink size={14}/></a>
      </div>
    </header>
    <section className="no-print mx-auto max-w-5xl px-4 pt-6">
      <div className="border border-[#63422d] bg-[#17100c] p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck size={20} className="mt-1 shrink-0 text-[#e1a16f]"/>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[#e1a16f]">Actual Mindprint report engine · Public evidence only</p>
            <h1 className="mt-2 text-xl font-semibold">{person.name}</h1>
            <p className="mt-2 text-sm text-white/75">The report below is generated from retrieved public pages through Mindprint's regular evidence extraction, scoring and Intel Report renderer. It is not the earlier hand-written example.</p>
            <p className="mt-3 text-xs text-white/65">Retrieved sources: {result?.retrieved ?? 0} of {result?.attempted ?? person.sources.length}. A professional biography written by someone else does not establish this person's communication style.</p>
          </div>
        </div>
      </div>
    </section>
    {result && result.retrieved > 0 && result.report.evidenceCount > 0 ? (
      <SharedIntelReport report={result.report} mp={result.mp} format="intel"/>
    ) : (
      <section className="mx-auto max-w-5xl px-4 py-10">
        <div className="border border-[#734a2e] p-6">
          <h2 className="text-2xl font-semibold">Full report not yet supported by retrieved evidence</h2>
          <p className="mt-3 text-sm leading-7 text-white/75">The scan could not obtain enough readable, attributable text to generate actual evidence-backed findings. Mindprint will not substitute made-up scores or observations.</p>
          <p className="mt-4 text-sm text-white/65">Check the public sources below or revisit the page after extraction is restored.</p>
        </div>
      </section>
    )}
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
        </div>
      </div>
    </section>
  </main>;
}

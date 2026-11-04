import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, GraduationCap, BriefcaseBusiness, ShieldCheck } from "lucide-react";
import { getPublicExample } from "@/lib/mindprint/public-examples";

export const Route = createFileRoute("/examples/$slug")({
  loader: ({ params }) => getPublicExample(params.slug) ?? null,
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? loaderData.name + " | Example Mindprint by Aetheris" : "Example Mindprint unavailable" },
      { name: "description", content: loaderData ? "Explore a source-attributed illustrative Mindprint of " + loaderData.name + ", including professional background and six evidence lenses." : "This example is unavailable." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ExampleMindprint,
});

function ExampleMindprint() {
  const person = Route.useLoaderData();
  const [imageFailed, setImageFailed] = useState(false);
  if (!person) return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-black px-5 text-white">
      <h1 className="text-2xl font-semibold">Example unavailable</h1>
      <p className="text-sm text-white/70">This public Mindprint example does not exist.</p>
      <Link to="/" className="border border-[#c58d60] px-5 py-3 text-sm text-[#e1a16f]">Back to Mindprint</Link>
    </main>
  );
  return (
    <main className="min-h-screen bg-black text-white">
      <header className="border-b border-[#493224] bg-[#090909] px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-wider text-white hover:text-[#e1a16f]">
            <ArrowLeft size={16} /> Mindprint
          </Link>
          <span className="border border-[#735038] px-3 py-2 font-mono text-[10px] uppercase tracking-[.15em] text-[#e1a16f]">Public example · Evidence-led</span>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
        <section className="grid overflow-hidden border border-[#503626] bg-[#100e0c] md:grid-cols-[minmax(0,350px)_1fr]">
          <div className="aspect-[4/3] overflow-hidden bg-[#1c1714] md:aspect-auto md:min-h-[380px]">
            {!imageFailed ? (
              <img src={person.portrait} alt={"Public editorial portrait of " + person.name} onError={() => setImageFailed(true)}
                className="h-full w-full object-cover object-top" loading="eager" referrerPolicy="no-referrer" />
            ) : <div className="flex h-full items-center justify-center font-display text-8xl text-[#b88765]" aria-label={person.name}>{person.name.split(" ").map(part => part[0]).join("")}</div>}
          </div>
          <div className="flex flex-col justify-center p-6 sm:p-10">
            <div className="font-mono text-[11px] uppercase tracking-[.2em] text-[#e1a16f]">MINDPRINT / Example profile</div>
            <h1 className="mt-5 font-display text-4xl leading-tight sm:text-5xl">{person.name}</h1>
            <p className="mt-3 text-sm text-white/70">{person.headline}</p>
            <p className="mt-6 text-sm leading-7 text-white/85">{person.introduction}</p>
            <p className="mt-5 text-[11px] text-white/50">{person.portraitCredit} · Editorial portrait, not identity verification</p>
            <a href="#lenses" className="mt-6 inline-flex min-h-11 w-fit items-center gap-2 border border-[#e1a16f] bg-[#e1a16f] px-5 py-3 font-mono text-xs font-semibold uppercase text-black hover:bg-[#ffd1a7]">Explore six lenses <ArrowRight size={16}/></a>
          </div>
        </section>

        <div className="mt-4 flex items-start gap-3 border-l-2 border-[#e1a16f] bg-[#19120f] p-4 text-sm leading-6 text-white/80">
          <ShieldCheck size={19} className="mt-1 shrink-0 text-[#e1a16f]" />
          <p><strong className="text-white">Illustrative public-source example, not a completed private scan.</strong> These are editorial observations about publicly documented work and messaging, not diagnoses, verified personality traits, endorsement by this person, or predictions about their behavior. The links below show the source material used.</p>
        </div>

        <section className="mt-8 grid gap-4 sm:grid-cols-2" aria-label="Documented professional background">
          <article className="border border-[#503626] p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><BriefcaseBusiness size={18} className="text-[#e1a16f]"/> Professional experience</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-white/80">
              {person.experience.map(item => <li className="border-l border-[#735038] pl-3" key={item}>{item}</li>)}
            </ul>
          </article>
          <article className="border border-[#503626] p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><GraduationCap size={18} className="text-[#e1a16f]"/> Education</h2>
            {person.education.length ? (
              <ul className="mt-4 space-y-3 text-sm leading-6 text-white/80">{person.education.map(item => <li className="border-l border-[#735038] pl-3" key={item}>{item}</li>)}</ul>
            ) : <p className="mt-4 text-sm leading-6 text-white/65">Education was not established by the public sources used for this example. No schools or degrees were assumed.</p>}
          </article>
        </section>

        <section id="lenses" className="scroll-mt-8 pt-12" aria-label="Six Mindprint example lenses">
          <div className="font-mono text-[11px] uppercase tracking-[.2em] text-[#e1a16f]">Six evidence lenses</div>
          <h2 className="mt-2 font-display text-3xl">What the public record shows</h2>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            {person.lenses.map((item, index) => (
              <article key={item.lens} className="border border-[#503626] bg-[#0d0d0d] p-5">
                <div className="font-mono text-[11px] uppercase tracking-widest text-[#e1a16f]">{String(index + 1).padStart(2, "0")} / {item.lens}</div>
                <p className="mt-4 text-sm leading-7 text-white/90">{item.observation}</p>
                <p className="mt-4 border-t border-[#443023] pt-3 text-xs leading-5 text-white/60">Evidence basis: {item.evidence}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-12 border border-[#503626] bg-[#10100f] p-5 sm:p-7" aria-label="Sources and citations">
          <h2 className="flex items-center gap-2 text-xl font-semibold"><BookOpen size={19} className="text-[#e1a16f]"/> Sources and verification</h2>
          <p className="mt-2 text-sm text-white/70">Open the original sources to confirm timelines, claims, and professional information. Examples reflect this selected material, not an exhaustive web investigation.</p>
          <div className="mt-5 flex flex-col gap-3">
            {person.sources.map(item => <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-between gap-3 border border-[#61402a] px-4 py-3 text-sm text-[#e1a16f] hover:bg-[#211810]">
              <span className="min-w-0 break-words">{item.label}</span><ExternalLink size={16} className="shrink-0"/>
            </a>)}
          </div>
        </section>

        <section className="mt-10 border border-[#7b5539] bg-[#1a120c] p-6 sm:p-8" aria-label="Next steps">
          <p className="font-mono text-[10px] uppercase tracking-[.18em] text-[#e1a16f]">Now see what Mindprint finds for you</p>
          <h2 className="mt-3 text-2xl font-semibold">Understand the people behind the decisions.</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75">Run a source-aware Mindprint or explore how Aetheris studies the friction between people, decisions, processes, and systems inside a company.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Link to="/" hash="try-mindprint" className="inline-flex min-h-12 items-center justify-center gap-2 bg-[#e1a16f] px-5 py-3 text-center font-mono text-xs font-semibold uppercase text-black">Create a Mindprint <ArrowRight size={16}/></Link>
            <a href="https://aetheris.technology/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 border border-[#e1a16f] px-5 py-3 text-center font-mono text-xs font-semibold uppercase text-white">How I can help your company <ExternalLink size={16}/></a>
          </div>
        </section>
      </div>
    </main>
  );
}

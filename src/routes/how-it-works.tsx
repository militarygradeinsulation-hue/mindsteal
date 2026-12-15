import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { COPYRIGHT_TEXT } from "@/components/mp/public-collapsible-section";
import { PUBLIC_ORIGIN, PUBLIC_NAME, mindprintFAQ, faqStructuredData, jsonLd } from "@/lib/mindprint/public-seo";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Mindprint Works | Professional Research & Meeting Preparation" },
      { name: "description", content: "How Mindprint examines professional communication evidence, identifies research gaps, and helps prepare better sales conversations and business decisions." },
      { property: "og:title", content: "How Mindprint Works | Mindprint Software by Aetheris" },
      { property: "og:description", content: "Evidence-backed professional communication research, cited Mindprint examples and practical meeting preparation." },
      { property: "og:url", content: PUBLIC_ORIGIN + "/how-it-works" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: PUBLIC_ORIGIN + "/how-it-works" }],
    scripts: [{ type: "application/ld+json", children: jsonLd(faqStructuredData) }],
  }),
  component: HowItWorks,
});

function HowItWorks() {
  return (
    <div className="min-h-screen bg-black text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--accent-border)] px-5 py-5 md:px-12">
        <Logo />
        <Link to="/" className="ms-action ms-action-primary px-5">View Mindprint examples <ArrowRight size={15} /></Link>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-12 md:px-10 md:py-20">
        <div className="ms-stencil-label">MINDPRINT / HOW IT WORKS</div>
        <h1 className="ms-stencil-heading mt-5 max-w-4xl text-[clamp(34px,5vw,60px)]">From a professional profile to evidence-backed insights</h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-fg-muted">
          {PUBLIC_NAME} examines attributable professional language, not private thoughts.
          Review real source-backed Mindprint and Golden Report examples, see what the evidence supports,
          and use observed communication patterns to prepare better conversations. A public profile is a starting point, not proof of full access.
        </p>
        <section aria-label="The four steps" className="mt-12 grid gap-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)] sm:grid-cols-2">
          {[
            ["01", "Start with attributable sources", "Look at available professional posts, biographies, interviews, company material and other public evidence. A URL does not guarantee access to restricted pages."],
            ["02", "Separate facts from hypotheses", "See cited excerpts, uncertainties and missing information. Mindprint describes observed communication and decision framing without claiming to know private motives."],
            ["03", "Prepare a better conversation", "Use documented priorities and communication signals to draft meeting questions, anticipate areas to verify and focus on the business problem first."],
            ["04", "Compare with business intelligence", "Explore Golden Reports for operating friction, conversion pathways and competitor context. Financial scenarios need the company's own records before they can be confirmed."],
          ].map(([number, title, detail]) => (
            <div key={number} className="bg-black p-6">
              <span className="ms-stencil-index">{number} / PROCESS</span>
              <h2 className="mt-4 text-xl font-semibold">{title}</h2>
              <p className="mt-3 text-sm leading-7 text-fg-muted">{detail}</p>
            </div>
          ))}
        </section>
        <section className="mt-16" aria-labelledby="faq-heading">
          <span className="ms-stencil-label">FREQUENTLY ASKED QUESTIONS</span>
          <h2 id="faq-heading" className="ms-stencil-heading mb-7 mt-3 text-3xl md:text-4xl">Questions, answered</h2>
          <div className="divide-y divide-[color:var(--accent-border)] border-y border-[color:var(--accent-border)]">
            {mindprintFAQ.map(({ question, answer }) => (
              <article key={question} className="py-6">
                <h3 className="text-base font-semibold text-white md:text-lg">{question}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-7 text-fg-muted">{answer}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="mt-12 border border-[color:var(--accent-border)] p-6 md:p-8">
          <div className="flex gap-3"><ShieldCheck size={20} className="shrink-0 text-[#d39266]" />
            <div>
              <h2 className="text-lg font-semibold">Evidence before inference</h2>
              <p className="mt-2 text-sm leading-7 text-fg-muted">
                A profile cannot establish private motives, medical conditions, actual workplace performance, or an individual's future decisions. Source limits remain visible, and human review matters.
              </p>
              <div className="mt-5 flex flex-wrap gap-4 text-xs text-[#d9a17b]">
                <Link to="/methodology" className="underline underline-offset-4">Methodology and guardrails</Link>
                <Link to="/privacy" className="underline underline-offset-4">Privacy and data retention</Link>
                <Link to="/purchase-info" className="underline underline-offset-4">Payment and delivery information</Link>
              </div>
            </div>
          </div>
        </section>
        <Link to="/" className="ms-action ms-action-primary mt-10 inline-flex px-6">See Mindprint and Golden Report examples <ArrowRight size={16}/></Link>
      </main>
      <footer className="mx-auto max-w-5xl border-t border-[color:var(--accent-border)] px-5 py-7 font-mono text-[10px] text-fg-muted">{COPYRIGHT_TEXT}</footer>
    </div>
  );
}

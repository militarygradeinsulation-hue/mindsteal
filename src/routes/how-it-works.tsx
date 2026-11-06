import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { COPYRIGHT_TEXT } from "@/components/mp/public-collapsible-section";
import { PUBLIC_ORIGIN, PUBLIC_NAME, mindprintFAQ, faqStructuredData, jsonLd } from "@/lib/mindprint/public-seo";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Mindprint Works | LinkedIn Scan, Free Preview & $20 Report" },
      { name: "description", content: "How Mindprint Software by Aetheris scans public professional material, explains its evidence, and delivers an optional $49 Full intelligence report by email." },
      { property: "og:title", content: "How Mindprint Works | Mindprint Software by Aetheris" },
      { property: "og:description", content: "Evidence-backed LinkedIn profile previews, source limitations, $49 Full reports and private email delivery." },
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
        <Link to="/" className="ms-action ms-action-primary px-5">Scan a LinkedIn profile <ArrowRight size={15} /></Link>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-12 md:px-10 md:py-20">
        <div className="ms-stencil-label">MINDPRINT / HOW IT WORKS</div>
        <h1 className="ms-stencil-heading mt-5 max-w-4xl text-[clamp(34px,5vw,60px)]">From a professional profile to evidence-backed insights</h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-fg-muted">
          {PUBLIC_NAME} examines attributable professional language, not private thoughts.
          It starts with a free LinkedIn URL scan, shows the evidence available, and only
          offers the $49 Full report when the record supports deeper analysis.
        </p>
        <section aria-label="The four steps" className="mt-12 grid gap-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)] sm:grid-cols-2">
          {[
            ["01", "Enter your URL", "Use your own LinkedIn URL or a profile you have permission to analyze. No login required for the public preview."],
            ["02", "Review the evidence", "Mindprint checks attributable public text, shows genuinely different examples, and reports missing coverage."],
            ["03", "Unlock when supported", "When enough professional text exists, the complete report is available for a one-time $49 Full report purchase."],
            ["04", "Receive your report", "With payment and email integrations active, verified payment triggers an automatic full-report email and a private printable link."],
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
        <Link to="/" className="ms-action ms-action-primary mt-10 inline-flex px-6">Create my free preview <ArrowRight size={16}/></Link>
      </main>
      <footer className="mx-auto max-w-5xl border-t border-[color:var(--accent-border)] px-5 py-7 font-mono text-[10px] text-fg-muted">{COPYRIGHT_TEXT}</footer>
    </div>
  );
}

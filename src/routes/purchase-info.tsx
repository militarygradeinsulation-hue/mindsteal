import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { COPYRIGHT_TEXT } from "@/components/mp/public-collapsible-section";
import { PUBLIC_ORIGIN, AETHERIS_SITE } from "@/lib/mindprint/public-seo";

export const Route = createFileRoute("/purchase-info")({
  head: () => ({
    meta: [
      { title: "Mindprint and Golden Report Packages | Scope & Purchase Information" },
      { name: "description", content: "Learn about Mindprint and Golden Report intelligence packages, evidence limits, proposed engagement scope and purchase terms before payment." },
      { property: "og:title", content: "Mindprint Intelligence Packages and Purchase Information" },
      { property: "og:description", content: "Review current report packages, evidence requirements and confirmed payment and delivery terms." },
      { property: "og:url", content: PUBLIC_ORIGIN + "/purchase-info" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: PUBLIC_ORIGIN + "/purchase-info" }],
  }),
  component: PurchaseInformation,
});

function PurchaseInformation() {
  return (
    <div className="min-h-screen bg-black text-white">
      <header className="flex items-center justify-between gap-4 border-b border-[color:var(--accent-border)] px-5 py-5 md:px-12"><Logo /><Link to="/" className="ms-action px-5">Back to Mindprint <ArrowRight size={15}/></Link></header>
      <main className="mx-auto max-w-4xl px-5 py-12 md:py-16">
        <div className="ms-stencil-label">MINDPRINT / PURCHASE INFORMATION</div>
        <h1 className="ms-stencil-heading mt-5 text-4xl md:text-5xl">Intelligence before commitment.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-8 text-fg-muted">The homepage lists business and professional intelligence packages, with report examples visitors can inspect before contacting Aetheris. <strong className="text-white">Review scope, evidence limitations, total cost and delivery conditions before purchasing.</strong> Payment must be explicitly confirmed; this page is not an active checkout.</p>
        <div className="mt-9 space-y-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)]">
          {[
            ["1. Examine examples", "View publicly approved Golden Reports and Mindprint dossiers. Distinguish observed findings from model estimates and research gaps."],
            ["2. Qualify for a conversation", "Complete the three-question eligibility check on the homepage. Contact details are collected only after all three requirements are answered yes."],
            ["3. Confirm the engagement", "Discuss the specific companies, reporting scope, evidence standards, delivery format, commercial terms and any written performance guarantee before signing or paying."],
            ["4. Obtain verified payment instructions", "No payment is collected on this page. Payment and automated delivery features are separate from qualification and must be confirmed as operational before use."],
          ].map(([title, detail]) => <section key={title} className="bg-black p-6"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 text-sm leading-7 text-fg-muted">{detail}</p></section>)}
        </div>
        <h2 className="mt-11 text-xl font-semibold">Report limitations</h2>
        <p className="mt-3 text-sm leading-7 text-fg-muted">The report presents evidence-supported professional communication hypotheses, not verified diagnoses or guarantees about future behavior. Public sources may be missing or inaccurate. The buyer should confirm the source record and interpretations.</p>
        <h2 className="mt-9 text-xl font-semibold">Support and purchase questions</h2>
        <p className="mt-3 text-sm leading-7 text-fg-muted">For payment, delivery or refund questions, use the official Aetheris Technology contact information. Any guarantee, refund right, deliverable and timeline must be stated in the written agreement. No unverified productivity or financial result is implied.</p>
        <div className="mt-8 flex flex-wrap gap-5 text-sm text-[#d9a17b]">
          <a href={AETHERIS_SITE} rel="noreferrer noopener" target="_blank" className="underline underline-offset-4">Contact Aetheris Technology</a>
          <Link to="/privacy" className="underline underline-offset-4">Privacy and retention</Link>
          <Link to="/how-it-works" className="underline underline-offset-4">How the research works</Link>
        </div>
      </main>
      <footer className="mx-auto max-w-4xl border-t border-[color:var(--accent-border)] px-5 py-8 font-mono text-[10px] text-fg-muted">{COPYRIGHT_TEXT}</footer>
    </div>
  );
}

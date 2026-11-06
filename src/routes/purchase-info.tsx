import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { COPYRIGHT_TEXT } from "@/components/mp/public-collapsible-section";
import { PUBLIC_ORIGIN, AETHERIS_SITE } from "@/lib/mindprint/public-seo";

export const Route = createFileRoute("/purchase-info")({
  head: () => ({
    meta: [
      { title: "Mindprint Full $49 / Intel $99 Reports | Payment & Email Delivery" },
      { name: "description", content: "Details of the one-time $49 Full or $99 Intel Mindprint report purchase: evidence eligibility, secure Stripe checkout, automatic Resend delivery and support." },
      { property: "og:title", content: "Mindprint Full $49 / Intel $99 One-Time" },
      { property: "og:description", content: "Review evidence eligibility, secure checkout and how the full Mindprint report reaches your inbox." },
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
      <header className="flex items-center justify-between gap-4 border-b border-[color:var(--accent-border)] px-5 py-5 md:px-12"><Logo /><Link to="/" className="ms-action px-5">Back to scan <ArrowRight size={15}/></Link></header>
      <main className="mx-auto max-w-4xl px-5 py-12 md:py-16">
        <div className="ms-stencil-label">MINDPRINT / PURCHASE INFORMATION</div>
        <h1 className="ms-stencil-heading mt-5 text-4xl md:text-5xl">One report. One payment.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-8 text-fg-muted">Mindprint offers a free professional preview. A full report is available for <strong className="text-white">$49 USD for Full or $99 USD for Intel, one time</strong>, only when sufficient evidence is present and checkout is operational. No subscription is included.</p>
        <div className="mt-9 space-y-px border border-[color:var(--accent-border)] bg-[color:var(--accent-border)]">
          {[
            ["1. Review the preview", "Source coverage and missing information are shown before a purchase. A limited-evidence scan cannot be purchased as a full report."],
            ["2. Pay through Stripe", "When checkout is enabled, the purchaser enters a delivery email, reviews the one-time charge, and pays through Stripe. Payment card details are not entered into Mindprint."],
            ["3. Automatic email delivery", "After Stripe verifies successful payment, the server sends the complete HTML intelligence report through Resend to the checkout email. The email includes a private report link with a browser Print / Save PDF option."],
            ["4. If something goes wrong", "Returning from Stripe shows the current delivery status and can retry a failed email. Keep your Stripe receipt and contact Aetheris Technology using its official website if a report does not arrive."],
          ].map(([title, detail]) => <section key={title} className="bg-black p-6"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 text-sm leading-7 text-fg-muted">{detail}</p></section>)}
        </div>
        <h2 className="mt-11 text-xl font-semibold">Report limitations</h2>
        <p className="mt-3 text-sm leading-7 text-fg-muted">The report presents evidence-supported professional communication hypotheses, not verified diagnoses or guarantees about future behavior. Public sources may be missing or inaccurate. The buyer should confirm the source record and interpretations.</p>
        <h2 className="mt-9 text-xl font-semibold">Support and purchase questions</h2>
        <p className="mt-3 text-sm leading-7 text-fg-muted">For delivery problems or refund questions, retain the Stripe receipt and contact the report seller through the official Aetheris Technology website. Any refund entitlement is governed by the policy presented by the seller and applicable law; this page does not promise an automatic refund.</p>
        <div className="mt-8 flex flex-wrap gap-5 text-sm text-[#d9a17b]">
          <a href={AETHERIS_SITE} rel="noreferrer noopener" target="_blank" className="underline underline-offset-4">Contact Aetheris Technology</a>
          <Link to="/privacy" className="underline underline-offset-4">Privacy and retention</Link>
          <Link to="/how-it-works" className="underline underline-offset-4">How the scan works</Link>
        </div>
      </main>
      <footer className="mx-auto max-w-4xl border-t border-[color:var(--accent-border)] px-5 py-8 font-mono text-[10px] text-fg-muted">{COPYRIGHT_TEXT}</footer>
    </div>
  );
}

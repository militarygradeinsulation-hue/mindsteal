import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/mp/shell";
import { COPYRIGHT_TEXT } from "@/components/mp/public-collapsible-section";
import { PUBLIC_ORIGIN, AETHERIS_SITE } from "@/lib/mindprint/public-seo";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy & Report Data | Mindprint Software by Aetheris" },
      { name: "description", content: "How Mindprint handles authorized professional profile scans, paid reports, email delivery, public source material, retention and source limitations." },
      { property: "og:title", content: "Mindprint Privacy & Data Retention" },
      { property: "og:description", content: "Data used in public Mindprint reports, how long it remains available, and how to request support." },
      { property: "og:url", content: PUBLIC_ORIGIN + "/privacy" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: PUBLIC_ORIGIN + "/privacy" }],
  }),
  component: PrivacyPage,
});

const sections = [
  ["What we process", "To generate a public Mindprint preview, the software processes the LinkedIn profile URL you submit, professional text retrieved from attributable public websites, and any professional writing you choose to paste. It also generates model-supported interpretations that are explicitly labeled as hypotheses."],
  ["Website submission intake", "If you consent to save your public homepage or embedded scanner submission, attributable professional material and the generated quick Mindprint may be added automatically to Aetheris Technology’s private Mindprint library, inside a Website submissions folder flagged for human review. A limited scan without meaningful attributable evidence is not automatically added. These saved records are separate from time-limited unpaid checkout previews and remain in the owner workspace until reviewed or removed. To request deletion, contact Aetheris Technology."],
  ["Source limitations", "A LinkedIn URL is not a LinkedIn account connection. Some profiles are not publicly accessible. Mindprint does not claim to retrieve private account content, verify a person's identity from a link alone, or read private thoughts. Public profiles may be incomplete or outdated."],
  ["Checkout and delivery", "For eligible full-report purchases, the checkout email, order reference, purchase status and report are processed by the Mindprint backend. Stripe handles payment. Resend is used to send the full report by email and the private print-ready link. Your email copy is retained according to your email provider settings."],
  ["Ask This Report", "When you ask a report question, the selected report material and your conversation are processed through the Lovable AI gateway to generate an answer. The assistant is scoped to that report and does not independently verify private-life predictions. Report conversations are stored in your browser: local storage for private workspace reports and session storage for purchased reports, unless you clear them. Questions are not treated as new verified evidence. Daily usage limits help protect the service."],
  ["Data retention", "Eligible unpaid full-report previews expire after approximately 48 hours. Delivered report links expire after 90 days. Background cleanup currently runs opportunistically during new scans, so deletion from storage may occur after the expiration date. Failed paid deliveries are kept until the delivery issue can be resolved."],
  ["Abuse protection and analytics", "To limit misuse, the server records salted hashes of network identifiers and profile URLs for scan quotas, rather than retaining raw IP addresses in the scan-quota table. Old quota entries are eligible for removal after 24 hours. The hosting platform also offers website traffic analytics."],
  ["Privacy and human review", "Mindprint's public reports are professional-communication research, not psychological diagnoses or verified employment assessments. Do not use a report as the sole basis for a consequential decision. Do not submit private, confidential or sensitive information without permission."],
  ["Questions or removal requests", "For questions about a purchase, report, or an access/deletion request, contact Aetheris Technology using the contact details on the official Aetheris website. Include the purchase reference if relevant, but never send payment card details or private access tokens through a public form."],
] as const;

function PrivacyPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <header className="flex items-center justify-between gap-4 border-b border-[color:var(--accent-border)] px-5 py-5 md:px-12"><Logo /><Link to="/" className="ms-action px-5">Back to scan <ArrowRight size={15}/></Link></header>
      <main className="mx-auto max-w-4xl px-5 py-12 md:py-16">
        <div className="ms-stencil-label">MINDPRINT / PRIVACY</div>
        <h1 className="ms-stencil-heading mt-5 text-4xl md:text-5xl">Privacy & data handling</h1>
        <p className="mt-5 text-sm leading-7 text-fg-muted">What the public report experience collects, what providers it uses, and its current evidence and retention limits. Last reviewed October 31, 2026.</p>
        <div className="mt-9 divide-y divide-[color:var(--accent-border)] border-y border-[color:var(--accent-border)]">
          {sections.map(([title, body]) => <section key={title} className="py-6"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-3 text-sm leading-7 text-fg-muted">{body}</p></section>)}
        </div>
        <div className="mt-8 flex flex-wrap gap-5 text-sm text-[#d9a17b]">
          <a href={AETHERIS_SITE} rel="noreferrer noopener" target="_blank" className="underline underline-offset-4">Contact Aetheris Technology</a>
          <Link to="/purchase-info" className="underline underline-offset-4">Purchase & delivery information</Link>
        </div>
      </main>
      <footer className="mx-auto max-w-4xl border-t border-[color:var(--accent-border)] px-5 py-8 font-mono text-[10px] text-fg-muted">{COPYRIGHT_TEXT}</footer>
    </div>
  );
}

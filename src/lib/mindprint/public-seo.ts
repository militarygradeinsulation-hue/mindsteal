/**
 * Public SEO/AEO descriptions. No private scan, payment, or customer data.
 */
export const PUBLIC_ORIGIN = "https://mindsteal.lovable.app";
export const AETHERIS_SITE = "https://businessforensics.tech";
export const PUBLIC_NAME = "Mindprint Software by Aetheris";

export const mindprintFAQ = [
  {
    question: "What is Mindprint Software by Aetheris?",
    answer: "Mindprint analyzes attributable professional writing to show observed communication, decision-framing, and collaboration signals. Each interpretation is linked to its evidence and limitations. It does not read thoughts, diagnose a person, or guarantee future behavior.",
  },
  {
    question: "Can I scan a LinkedIn profile with only its URL?",
    answer: "Start with a LinkedIn personal-profile URL and confirm that it is your profile or that you have permission. Mindprint looks for publicly available professional text and websites explicitly linked to that profile. LinkedIn can restrict what is publicly accessible, so additional text may be needed.",
  },
  {
    question: "What happens if LinkedIn does not provide enough information?",
    answer: "Mindprint displays what it actually found, even when evidence is limited. You can add your professional About section or posts to improve coverage. A thin scan cannot be upgraded to a full paid report.",
  },
  {
    question: "What do I get for free?",
    answer: "The free preview shows available evidence coverage, up to two different source-backed highlights, and what remains unknown. The preview is not a full personality assessment.",
  },
  {
    question: "How much is a full Mindprint report?",
    answer: "The full professional intelligence report is priced at $20 USD as a one-time purchase when sufficient source material exists and checkout is enabled. It provides deeper sourced analysis, context, limits, and practical questions to verify the findings.",
  },
  {
    question: "How will the full report be delivered?",
    answer: "Once the payment and email integrations are active, Stripe confirms the purchase and Mindprint automatically emails the complete report through Resend. The email includes a private link for viewing and printing or saving the report as a PDF.",
  },
  {
    question: "Is Mindprint a psychological test or a hiring tool?",
    answer: "No. Mindprint presents hypotheses about professional communication drawn from observable text. It is not a validated personality test or a medical diagnosis and must not be the sole basis for hiring, promotion, termination, credit, or other consequential decisions.",
  },
  {
    question: "How long are reports stored?",
    answer: "Unpaid previews are set to expire after 48 hours. Paid report links are set to expire 90 days after delivery. Automatic cleanup runs opportunistically, so stored copies may remain until cleanup occurs. The complete report is also included in the delivery email.",
  },
] as const;

const publisher = {
  "@type": "Organization",
  "@id": PUBLIC_ORIGIN + "/#publisher",
  name: "Aetheris Technology",
  url: AETHERIS_SITE,
};
const website = {
  "@type": "WebSite",
  "@id": PUBLIC_ORIGIN + "/#website",
  name: PUBLIC_NAME,
  url: PUBLIC_ORIGIN + "/",
  publisher: { "@id": PUBLIC_ORIGIN + "/#publisher" },
};
const software = {
  "@type": "WebApplication",
  "@id": PUBLIC_ORIGIN + "/#application",
  name: PUBLIC_NAME,
  url: PUBLIC_ORIGIN + "/",
  description: "Source-aware professional communication intelligence: scan an authorized LinkedIn profile for a free evidence-backed preview, then purchase a full report for $20 when enough evidence exists.",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  provider: { "@id": PUBLIC_ORIGIN + "/#publisher" },
  offers: {
    "@type": "Offer",
    name: "Free evidence-backed professional preview",
    price: "0",
    priceCurrency: "USD",
    url: PUBLIC_ORIGIN + "/#try-mindprint",
    description: "Free preview; a complete report costs $20 when sufficient public evidence supports it.",
  },
};
const paidService = {
  "@type": "Service",
  "@id": PUBLIC_ORIGIN + "/#full-report",
  name: "Mindprint Full Intelligence Report",
  description: "Detailed, evidence-referenced professional intelligence report by email, when source coverage supports one.",
  provider: { "@id": PUBLIC_ORIGIN + "/#publisher" },
  offers: {
    "@type": "Offer",
    price: "20",
    priceCurrency: "USD",
    url: PUBLIC_ORIGIN + "/#try-mindprint",
  },
};

export const homepageStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    publisher, website, software, paidService,
    {
      "@type": "WebPage",
      "@id": PUBLIC_ORIGIN + "/#webpage",
      name: PUBLIC_NAME + " | LinkedIn Profile Intelligence",
      url: PUBLIC_ORIGIN + "/",
      isPartOf: { "@id": PUBLIC_ORIGIN + "/#website" },
      about: { "@id": PUBLIC_ORIGIN + "/#application" },
    },
  ],
};

export const faqStructuredData = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": PUBLIC_ORIGIN + "/how-it-works#faq",
  url: PUBLIC_ORIGIN + "/how-it-works",
  mainEntity: mindprintFAQ.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
};

export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

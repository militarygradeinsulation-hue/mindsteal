/**
 * Public SEO/AEO descriptions. No private scan, payment, or customer data.
 */
export const PUBLIC_ORIGIN = "https://mindsteal.lovable.app";
export const AETHERIS_SITE = "https://aetheris.technology";
export const PUBLIC_NAME = "Mindprint Software by Aetheris";

export const mindprintFAQ = [
  {
    question: "What does Mindprint analyze?",
    answer: "Mindprint examines available, attributable professional communication and published business context. It highlights language, decision framing, stated priorities and possible collaboration patterns, with cited evidence and limitations. It does not read thoughts, diagnose a person, or guarantee future behavior.",
  },
  {
    question: "How does Mindprint help with sales meetings?",
    answer: "Use public professional evidence to prepare a relevant opening, identify the subject's stated priorities, plan thoughtful questions and avoid unsupported assumptions. These are conversation-planning hypotheses, not guaranteed predictions or private insights.",
  },
  {
    question: "Does Mindprint optimize LinkedIn profiles or rankings?",
    answer: "No. Mindprint is designed for professional communication research, meeting preparation and evidence-led business intelligence. It does not promise LinkedIn profile ranking, recruiter visibility or resume optimization.",
  },
  {
    question: "Can I supply a LinkedIn URL?",
    answer: "LinkedIn and other professional URLs can serve as research starting points. Public retrieval varies by platform and privacy setting. Mindprint cannot guarantee a full scrape or access restricted material; supply or authorize additional text when needed.",
  },
  {
    question: "What if there is not enough evidence?",
    answer: "The report identifies research gaps and limits conclusions to the material actually available. Missing evidence is not replaced with invented quotes, psychological claims or fabricated confidence.",
  },
  {
    question: "Can I review examples before contacting Aetheris?",
    answer: "Yes. The homepage displays example Mindprint dossiers and Golden Reports. Golden Report amounts are modeled exposure scenarios rather than financially verified losses.",
  },
  {
    question: "How do I qualify for a business engagement?",
    answer: "The homepage offers a three-question eligibility check for companies reporting $5 million to $25 million in revenue, with active CRM, sales and marketing, and prior frustration with agencies or consultants. Contact information is requested only after all three answers are yes.",
  },
  {
    question: "Is Mindprint a psychological test or hiring score?",
    answer: "No. It is not a validated personality assessment, mental-health diagnosis or employee suitability verdict. Public communication evidence must not be the sole basis of consequential employment or credit decisions.",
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
  "@type": "SoftwareApplication",
  "@id": PUBLIC_ORIGIN + "/#application",
  name: PUBLIC_NAME,
  url: PUBLIC_ORIGIN + "/",
  description: "Evidence-backed professional communication and business intelligence, including meeting preparation, source-linked Mindprint dossiers, and business forensics examples.",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  provider: { "@id": PUBLIC_ORIGIN + "/#publisher" },
};
const intelligenceService = {
  "@type": "Service",
  "@id": PUBLIC_ORIGIN + "/#intelligence-service",
  name: "Mindprint and Golden Report business intelligence",
  description: "Research-based company intelligence and professional communication preparation, with evidence limitations and engagement scope agreed before purchase.",
  provider: { "@id": PUBLIC_ORIGIN + "/#publisher" },
  areaServed: "US",
};

export const homepageStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    publisher, website, software, intelligenceService,
    {
      "@type": "WebPage",
      "@id": PUBLIC_ORIGIN + "/#webpage",
      name: PUBLIC_NAME + " | Business and Professional Communication Intelligence",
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

import { MINDPRINT_ORIGIN } from "./app-origin";
/**
 * Public SEO/AEO descriptions. No private scan, payment, or customer data.
 */
export const PUBLIC_ORIGIN = MINDPRINT_ORIGIN;
export const AETHERIS_SITE = "https://aetheris.technology";
export const PUBLIC_NAME = "Mindprint Software by Aetheris";

/** Each answer is rendered as visible HTML on /how-it-works. */
export const mindprintFAQ = [
  {
    question: "What is Mindprint by Aetheris?",
    answer: "Mindprint is evidence-backed business and professional communication intelligence software. It organizes attributable professional sources into source-linked dossiers, supports meeting preparation, and helps identify business friction through Golden Reports.",
  },
  {
    question: "What is a Golden Report?",
    answer: "A Golden Report is an Aetheris business forensics report that examines public website evidence, customer acquisition paths, positioning, search visibility and possible operating friction. Financial exposure is modeled, not a verified loss; company records are needed to confirm it.",
  },
  {
    question: "What is Mind Space?",
    answer: "Mind Space is an interactive 3D environment for exploring a saved Mindprint's source-linked professional records, connections and Life Trail. Dated records can be explored over time, while undated records and open questions remain separate. It is an evidence visualization, not a scan of a person's brain or consciousness.",
  },
  {
    question: "How does Mindprint distinguish facts from interpretations?",
    answer: "Mindprint links professional observations to their sources, identifies contradictions and research gaps, and labels supported hypotheses separately from documented facts. Confidence indicates evidence strength, not psychological certainty.",
  },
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
  logo: PUBLIC_ORIGIN + "/favicon.svg",
  founder: { "@id": "https://josephtoneymsbaibm.com/#person" },
  sameAs: ["https://businessforensics.tech/", "https://aetheris.technology/"],
};
/** Same Person @id as businessforensics.tech and josephtoneymsbaibm.com, so
 * answer engines merge Mindprint's creator into one entity. */
const creator = {
  "@type": "Person",
  "@id": "https://josephtoneymsbaibm.com/#person",
  name: "Joseph Toney",
  jobTitle: "Business Forensic Architect",
  description: "Marine combat veteran, two-time founder, and the creator of Business Forensics: an evidence-first method for finding the revenue a company loses between its systems, its teams, and its buyers.",
  url: "https://businessforensics.tech/who-is-joseph-toney",
  sameAs: ["https://www.linkedin.com/in/thejosephtoney", "https://www.youtube.com/@businessforensicarchitect", "https://josephtoneymsbaibm.com/", "https://businessforensics.tech/who-is-joseph-toney"],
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
  creator: { "@id": creator["@id"] },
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
    publisher, creator, website, software, intelligenceService,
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
  name: "How Mindprint works",
  isPartOf: { "@id": PUBLIC_ORIGIN + "/#website" },
  publisher: { "@id": PUBLIC_ORIGIN + "/#publisher" },
  mainEntity: mindprintFAQ.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
};

export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Route-specific, server-rendered metadata for indexable product and guide pages. */
export function publicPageHead(
  path: string,
  title: string,
  description: string,
  options: { type?: "website" | "article"; schema?: unknown; image?: string; imageAlt?: string } = {},
) {
  const url = PUBLIC_ORIGIN + path;
  const image = PUBLIC_ORIGIN + (options.image ?? "/mindprint-proof-hero.webp");
  const imageAlt = options.imageAlt ?? "Joseph Toney introducing Mindprint business and professional intelligence";
  const schema = options.schema ?? {
    "@context": "https://schema.org",
    "@graph": [
      publisher, website, software,
      {
        "@type": "WebPage",
        "@id": url + "#webpage",
        url, name: title, description,
        isPartOf: { "@id": website["@id"] },
        publisher: { "@id": publisher["@id"] },
        about: { "@id": software["@id"] },
      },
    ],
  };
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { property: "og:type", content: options.type ?? "website" },
      { property: "og:site_name", content: PUBLIC_NAME },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { property: "og:image:alt", content: imageAlt },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
      { name: "twitter:image:alt", content: imageAlt },
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: [{ type: "application/ld+json", children: jsonLd(schema) }],
  };
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { DyPage, dyHead } from "@/components/dy-page";
import { ExamplesShowcase } from "@/components/dy-examples";
import {
  DyHero,
  HeroBanner,
  OperatingSystemShift,
  TheProblem,
} from "@/components/dy-sections";

const TITLE = "Digital You — A Personal Intelligence Operating System | AETHERIS";
const DESCRIPTION =
  "Digital You captures how a person thinks, decides, and communicates into a persistent Digital Core, then duplicates it across specialized roles: Executive, Marketing, Operations, Research, Content, Customer.";

export const Route = createFileRoute("/")({
  head: () => ({
    ...dyHead({ title: TITLE, description: DESCRIPTION, path: "/" }),
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: "Digital You — A Personal Intelligence Operating System",
          description: DESCRIPTION,
          author: { "@type": "Organization", name: "Aetheris Technology" },
        }),
      },
    ],
  }),
  component: HomePage,
});

const CHAPTERS: { to: string; label: string; body: string }[] = [
  {
    to: "/digital-core",
    label: "The Digital Core",
    body: "Thought capture, Decision DNA, Style DNA, and the memory graph that holds your reasoning.",
  },
  {
    to: "/digital-team",
    label: "The Digital Team",
    body: "One owner, multiple selves: Executive, Marketing, Operations, Research, Content, Customer.",
  },
  {
    to: "/engines",
    label: "Prediction & Engines",
    body: "What Would I Do? plus the intelligence engines that run continuously on your behalf.",
  },
  {
    to: "/autonomy",
    label: "Autonomy & Proof",
    body: "Escalating autonomy levels, evidence trails, and identity fidelity scoring.",
  },
  {
    to: "/platform",
    label: "Platform & Impact",
    body: "Aetheris integration, interfaces, legacy, and the measurable business outcome.",
  },
];

function HomePage() {
  return (
    <DyPage>
      <HeroBanner />
      <DyHero />
      <ExamplesShowcase />
      <TheProblem />
      <OperatingSystemShift />
      <ChapterIndex />
    </DyPage>
  );
}


function ChapterIndex() {
  return (
    <section id="chapters" className="chapter-section">
      <span className="section-eyebrow">The White Paper</span>
      <h2 className="section-title">Read it chapter by chapter</h2>
      <p className="section-lead">
        Each part of the system lives on its own page, so you can go as deep as you want without
        wading through everything at once.
      </p>
      <div className="dy-chapter-grid">
        {CHAPTERS.map((c) => (
          <Link key={c.to} to={c.to} className="dy-chapter-card">
            <h3 className="dy-chapter-title">{c.label}</h3>
            <p className="dy-chapter-body">{c.body}</p>
            <span className="dy-chapter-cta">Read →</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { DyPage, PageHeading, dyHead } from "@/components/dy-page";
import { NextChapter } from "@/components/dy-next";
import { EXAMPLES, ExampleLinkCard } from "@/components/dy-examples";

const TITLE = "Live Examples — Deployed Digital You Systems | AETHERIS";
const DESCRIPTION =
  "Explore live, deployed examples of Digital You in production, including the Forensic Marketing CRM command center, its reporting layer and its configuration surface.";

export const Route = createFileRoute("/examples")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/examples" }),
  component: Page,
});


function Page() {
  return (
    <DyPage>
      <PageHeading
        eyebrow="Examples"
        title="Systems already running."
        intro="Digital You is not a concept deck. These are live deployments you can open and operate right now."
      />
      <section className="chapter-section">
        <div className="dy-examples">
          {EXAMPLES.map((ex) => (
            <article key={ex.name} className="dy-example">
              <span className="dy-meta-label">{ex.eyebrow}</span>
              <h2 className="section-title serif-heading">{ex.name}</h2>
              <p className="dy-card-body">{ex.summary}</p>
              <ul className="dy-example-caps">
                {ex.capabilities.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="dy-example-links">
                {ex.links.map((l) => (
                  <ExampleLinkCard key={l.href} link={l} />
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
      <NextChapter to="/request-access" label="Request Access" />
    </DyPage>
  );
}

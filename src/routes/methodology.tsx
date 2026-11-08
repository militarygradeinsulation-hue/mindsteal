import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/mp/shell";
import { PublicCollapsibleSection, COPYRIGHT_TEXT } from "@/components/mp/public-collapsible-section";
import { SCORING } from "@/lib/mindprint/scoring";
import { PUBLIC_ORIGIN } from "@/lib/mindprint/public-seo";
import { btnPrimary } from "@/components/mp/kit";

export const Route = createFileRoute("/methodology")({
  head: () => ({
    meta: [
      { title: "How Mindprint Analyzes Professional Evidence | Methodology" },
      { name: "description", content: "How Mindprint checks source reliability, separates observations from hypotheses and supports professional meeting preparation without claiming psychological certainty." },
      { property: "og:title", content: "MINDPRINT Methodology & Guardrails" },
      { property: "og:description", content: "Cited professional communication evidence, uncertainty, meeting preparation and transparent limits behind Mindprint." },
      { property: "og:type", content: "article" },
      { property: "og:url", content: PUBLIC_ORIGIN + "/methodology" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: PUBLIC_ORIGIN + "/methodology" }],
  }),
  component: Methodology,
});

const GUARDRAILS = [
  ["Observable professional evidence only", "Only content the subject published professionally, or that you supplied, is analyzed. Every signal is traceable to its source."],
  ["Inference is not fact", "Conclusions are hypotheses with confidence, evidence count and source references. Nothing is presented as certain."],
  ["No sensitive attribute inference", "MINDPRINT does not infer race, ethnicity, religion, political affiliation, sexual orientation, disability, health or criminal propensity."],
  ["No diagnosis", "This is not a medical or psychological assessment. Terms describe communication patterns, not personality or mental state."],
  ["No impersonation", "Message Lab adapts structure and framing. It will not write as the person, and warns when output copies their unique phrasing."],
  ["No deception claims", "Contradictions are shown as potential tension with possible interpretations — never as dishonesty."],
  ["Source traceability", "Every claim opens an Explain drawer listing supporting and contradicting evidence."],
  ["Deletion and export", "You can export or delete any Mindprint and its underlying source data at any time (Settings)."],
  ["Weak evidence lowers confidence", "Thin, old or single-source evidence caps confidence. Missing data is never filled in."],
  ["Dated coverage", "Reports include scan date/time and evidence coverage."],
];

function Methodology() {
  return (
    <div className="min-h-screen bg-black">
      <header className="flex items-center justify-between gap-4 border-b border-[color:var(--accent-border)] px-6 py-5 md:px-10"><Logo /><Link to="/overview" className={btnPrimary}>Enter console</Link></header>
      <main className="mx-auto max-w-4xl px-6 pb-12 pt-10">

        <div className="ms-stencil-label mb-5">Methodology</div>
        <h1 className="ms-stencil-heading text-4xl md:text-5xl">How a Mindprint is built</h1>
        <p className="mt-4 text-fg-muted">Observable professional writing and public business context enter an evidence ledger. Repeated signals become provisional interpretations, then practical meeting questions. Each interpretation retains its source references and its limits.</p>


        <section aria-labelledby="meeting-prep-use" className="mt-9 border border-[color:var(--accent-border)] bg-[#0d1016] p-5 md:p-7">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#e6ad86]">Applied intelligence</p>
          <h2 id="meeting-prep-use" className="mt-3 text-xl font-semibold text-white">What the evidence helps you do before a meeting</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {[
              ["Research priorities", "Identify professional themes that appear in cited interviews, published writing and company materials."],
              ["Prepare questions", "Turn source-backed observations into questions about business challenges without inventing personal motives."],
              ["Verify in conversation", "Confirm what remains current, what the person actually means and where the available evidence was incomplete."],
            ].map(([title, detail]) => <article key={title} className="rounded-lg border border-white/10 bg-white/[.03] p-4">
              <h3 className="text-sm font-semibold text-[#e6ad86]">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-white/70">{detail}</p>
            </article>)}
          </div>
          <p className="mt-4 text-xs leading-6 text-white/60">Mindprint is not a LinkedIn ranking optimizer, a validated personality test or a prediction of the next decision someone will make.</p>
        </section>
        <div className="mt-9 border-x border-t border-[color:var(--accent-border)]">
          <PublicCollapsibleSection id="methodology-stages" number="01" label="Method" title="Analysis pipeline" description="The ten stages in a full Mindprint analysis.">
        <ol className="mt-10 grid gap-px overflow-hidden border border-white bg-line sm:grid-cols-2">
          {["Intake", "Normalize", "Extract signals", "Cluster patterns", "Detect contradictions", "Calculate confidence", "Build behavioral model", "Goal-specific strategy", "Conversation & meeting prep", "Save Mindprint"].map((s, i) => (
            <li key={s} className="flex gap-4 bg-panel p-4"><span className="font-mono text-amber">{String(i + 1).padStart(2, "0")}</span>{s}</li>
          ))}
        </ol>
          </PublicCollapsibleSection>
          <PublicCollapsibleSection id="methodology-confidence" number="02" label="Evidence" title="Confidence scoring" description="How source quality, repetition and contradictions affect evidence confidence.">
        <pre className="mt-4 overflow-x-auto border border-white bg-panel p-5 font-mono text-xs leading-relaxed text-fg-muted">{`contribution = base weight × source reliability × recency × observation type
claim score  = saturate(Σ contribution × repetition × cross-source agreement)
             − contradiction penalty   → clamped 0–100

recency half-life   ${SCORING.recencyHalfLifeDays} days (floor ${SCORING.recencyFloor})
observation weight  observed 1.0 · user-provided 0.8 · inferred 0.5
contradiction       −${SCORING.contradictionPenaltyPerRecord} per record, max −${SCORING.contradictionPenaltyMax}
< ${SCORING.minEvidenceForStrong} records       cannot exceed "Moderate"

Labels: Emerging < ${SCORING.thresholds.moderate} ≤ Moderate < ${SCORING.thresholds.strong} ≤ Strong < ${SCORING.thresholds.veryStrong} ≤ Very Strong`}</pre>
        <p className="mt-3 text-sm text-fg-muted">Scores express model confidence and relative signal strength. They are not scientific measurements of a person.</p>
          </PublicCollapsibleSection>
          <PublicCollapsibleSection id="guardrails" number="03" label="Safety and transparency" title="Guardrails" description="What Mindprint does not infer or claim, plus rights to export and delete.">
<div className="mt-4 space-y-px overflow-hidden border border-white bg-line">
          {GUARDRAILS.map(([t, d]) => <div key={t} className="bg-panel p-5"><div className="font-medium">{t}</div><p className="mt-1 text-sm text-fg-muted">{d}</p></div>)}
        </div>
          </PublicCollapsibleSection>
        </div>
      </main>
      <footer className="mx-auto max-w-4xl border-t border-[color:var(--accent-border)] px-6 py-8 font-mono text-[10px] leading-6 tracking-[.04em] text-fg-muted">
        <Link to="/" className="mb-4 inline-flex text-[#d9a17b] hover:text-white">Back to Mindprint</Link>
        <p>{COPYRIGHT_TEXT}</p>
      </footer>
    </div>
  );
}

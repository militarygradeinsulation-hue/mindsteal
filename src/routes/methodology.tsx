import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/mp/shell";
import { SCORING } from "@/lib/mindprint/scoring";
import { btnPrimary } from "@/components/mp/kit";

export const Route = createFileRoute("/methodology")({
  head: () => ({
    meta: [
      { title: "Methodology & Guardrails — MINDPRINT" },
      { name: "description", content: "How MINDPRINT turns observable professional evidence into explainable hypotheses, and what it will never do." },
      { property: "og:title", content: "MINDPRINT Methodology & Guardrails" },
      { property: "og:description", content: "Evidence ledger, confidence scoring and safety guardrails behind MINDPRINT." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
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
    <div className="min-h-screen bg-background forensic-grid">
      <header className="flex items-center justify-between px-6 py-5 md:px-10"><Logo /><Link to="/overview" className={btnPrimary}>Enter console</Link></header>
      <main className="mx-auto max-w-4xl px-6 pb-20">
        <div className="eyebrow mb-3 text-amber">Methodology</div>
        <h1 className="font-display text-4xl font-light md:text-5xl">How a Mindprint is built</h1>
        <p className="mt-4 text-fg-muted">Observable professional communication becomes an evidence ledger. Patterns across that ledger become hypotheses. Each hypothesis is scored for how well the evidence supports it.</p>

        <ol className="mt-10 grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2">
          {["Intake", "Normalize", "Extract signals", "Cluster patterns", "Detect contradictions", "Calculate confidence", "Build behavioral model", "Goal-specific strategy", "Conversation & meeting prep", "Save Mindprint"].map((s, i) => (
            <li key={s} className="flex gap-4 bg-panel p-4"><span className="font-mono text-amber">{String(i + 1).padStart(2, "0")}</span>{s}</li>
          ))}
        </ol>

        <h2 className="mt-14 font-display text-2xl font-light">Confidence scoring</h2>
        <pre className="mt-4 overflow-x-auto rounded-md border border-line bg-panel p-5 font-mono text-xs leading-relaxed text-fg-muted">{`contribution = base weight × source reliability × recency × observation type
claim score  = saturate(Σ contribution × repetition × cross-source agreement)
             − contradiction penalty   → clamped 0–100

recency half-life   ${SCORING.recencyHalfLifeDays} days (floor ${SCORING.recencyFloor})
observation weight  observed 1.0 · user-provided 0.8 · inferred 0.5
contradiction       −${SCORING.contradictionPenaltyPerRecord} per record, max −${SCORING.contradictionPenaltyMax}
< ${SCORING.minEvidenceForStrong} records       cannot exceed "Moderate"

Labels: Emerging < ${SCORING.thresholds.moderate} ≤ Moderate < ${SCORING.thresholds.strong} ≤ Strong < ${SCORING.thresholds.veryStrong} ≤ Very Strong`}</pre>
        <p className="mt-3 text-sm text-fg-muted">Scores express model confidence and relative signal strength. They are not scientific measurements of a person.</p>

        <h2 className="mt-14 font-display text-2xl font-light">Guardrails</h2>
        <div className="mt-4 space-y-px overflow-hidden rounded-md border border-line bg-line">
          {GUARDRAILS.map(([t, d]) => <div key={t} className="bg-panel p-5"><div className="font-medium">{t}</div><p className="mt-1 text-sm text-fg-muted">{d}</p></div>)}
        </div>
      </main>
    </div>
  );
}

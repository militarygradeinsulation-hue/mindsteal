import { Check, Minus } from "lucide-react";
import type { Model } from "../../lib/mindprint/model";
import type { Mindprint, ReportVersion } from "../../lib/mindprint/types";
import { analysisPipelineSummary } from "../../lib/mindprint/analysis-pipeline";

/** A real second report page, shared by Quick, Full and existing saved reports. */
export function AnalysisPipelinePage({
  mp, model, report,
}: {
  mp: Mindprint;
  model: Model;
  report: ReportVersion;
}) {
  const summary = analysisPipelineSummary(mp, model, report);
  return (
    <section
      className="ms-report-page ms-report-pipeline-page"
      aria-label="Mindprint analysis pipeline and scan coverage"
      data-testid="analysis-pipeline-page"
    >
      <header className="ms-pipeline-header">
        <div className="ms-pipeline-topline"><span>Analysis pipeline</span><span>02 / Methodology</span></div>
        <h2 className="ms-pipeline-title">What Mindprint scans for</h2>
        <p className="ms-pipeline-subtitle">
          <strong>{summary.name}</strong> <span aria-hidden="true">·</span> {summary.depth} <span aria-hidden="true">·</span> Goal: {summary.goal}
        </p>
        <div className="ms-pipeline-metrics" aria-label="Actual scan coverage">
          <div><strong>{summary.sourceCount}</strong><span>Text sources</span></div>
          <div><strong>{summary.evidenceCount}</strong><span>Evidence signals</span></div>
          <div><strong>{summary.categoryCount}</strong><span>Areas with signals</span></div>
          <div><strong>{summary.modelConfidence}</strong><span>Evidence confidence</span></div>
        </div>
        {summary.hasLinkedInReference && (
          <p className="ms-pipeline-source-note">
            LinkedIn URL is a reference, not proof of retrieval. Only saved source text is analyzed.
          </p>
        )}
      </header>

      <ol className="ms-pipeline-list">
        {summary.steps.map(step => (
          <li key={step.number} className="ms-pipeline-step" data-status={step.status}>
            <span className="ms-pipeline-number">{String(step.number).padStart(2, "0")}</span>
            <span className="ms-pipeline-icon" aria-hidden="true">
              {step.status === "limited" ? <Minus /> : <Check />}
            </span>
            <div className="ms-pipeline-step-body">
              <div className="ms-pipeline-step-heading">
                <h3>{step.title}</h3>
                <span className="ms-pipeline-state">{step.status === "limited" ? "Limited evidence" : step.status === "saved" ? "Saved" : "Analyzed"}</span>
              </div>
              <p className="ms-pipeline-purpose">{step.purpose}</p>
              <p className="ms-pipeline-result">{step.result}</p>
            </div>
          </li>
        ))}
      </ol>
      <footer className="ms-pipeline-footer">
        <span>Professional communication evidence, not a personality diagnosis.</span>
        <span>{summary.format} report · Methodology overview</span>
      </footer>
    </section>
  );
}

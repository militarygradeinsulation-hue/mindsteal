/**
 * Shared 10-stage scan methodology + truthful, scan-specific report summary.
 *
 * Keep this pure and client-safe: saved source/evidence counts are computed from
 * the current Mindprint, never fabricated from the intake animation or URL.
 */
import type { Mindprint, ReportVersion } from "./types";
import type { Model } from "./model";

export const ANALYSIS_PIPELINE_STAGES = [
  "Intake",
  "Normalize",
  "Extract Signals",
  "Cluster Patterns",
  "Detect Contradictions",
  "Calculate Confidence",
  "Build Behavioral Model",
  "Generate Goal-Specific Strategy",
  "Generate Conversation/Meeting Prep",
  "Save Mindprint",
] as const;

export type PipelineStatus = "analyzed" | "limited" | "saved";

export type AnalysisPipelineStep = {
  number: number;
  title: (typeof ANALYSIS_PIPELINE_STAGES)[number];
  purpose: string;
  result: string;
  status: PipelineStatus;
};

export type AnalysisPipelineSummary = {
  name: string;
  depth: string;
  goal: string;
  format: "Quick" | "Full" | "Intel";
  sourceCount: number;
  evidenceCount: number;
  sourceTypeCount: number;
  categoryCount: number;
  modelConfidence: string;
  categories: string[];
  hasLinkedInReference: boolean;
  steps: AnalysisPipelineStep[];
};

const counts = (value: number, singular: string, plural = singular + "s") =>
  value + " " + (value === 1 ? singular : plural);

/** Every status is descriptive, not a probability of someone acting a certain way. */
export function analysisPipelineSummary(
  mp: Mindprint,
  model: Model,
  report: Pick<ReportVersion, "version" | "format">,
): AnalysisPipelineSummary {
  // A URL or an inferred/enrichment record is not an analyzed text document.
  const sources = mp.sources.filter(s =>
    s.text?.trim() && s.observationType !== "inferred" && s.type !== "enrichment"
  );
  const categories = model.attention.categories.filter(c => c.count > 0).map(c => c.category);
  const evidenceCount = model.evidenceCount;
  const sourceTypeCount = model.sourceTypes.length;
  const hasEvidence = evidenceCount > 0;
  const status: PipelineStatus = hasEvidence ? "analyzed" : "limited";
  const textSegments = sources.reduce((n, s) => n + s.text.split(/[.!?\n]+/).filter(x => x.trim().length > 0).length, 0);
  const availableThinking = model.thinking.filter(d => d.claim.evidence.length > 0).length;
  const contradictions = model.contradictions.length;
  const format = report.format === "quick" ? "Quick" : report.format === "intel" ? "Intel" : "Full";
  const details: { purpose: string; result: string; status: PipelineStatus }[] = [
    {
      purpose: "Identify the person and accept available professional source material.",
      result: sources.length ? counts(sources.length, "text source") + " available." : "Person saved; no analyzable text source provided.",
      status: sources.length ? "analyzed" : "limited",
    },
    {
      purpose: "Clean supplied text and separate it into passages for review.",
      result: textSegments ? counts(textSegments, "text passage") + " processed." : "No text to normalize; URLs alone are not scanned.",
      status: textSegments ? "analyzed" : "limited",
    },
    {
      purpose: "Check language for communication, decision, trust and risk signals.",
      result: hasEvidence ? counts(evidenceCount, "evidence signal") + " extracted or rebuilt from saved sources." : "No supported behavioral signals identified.",
      status,
    },
    {
      purpose: "Group repeated themes across thinking, priorities and leadership.",
      result: categories.length ? counts(categories.length, "evidence area") + ": " + categories.slice(0, 4).join(", ") + (categories.length > 4 ? "…" : "") + "." : "No supported pattern clusters available.",
      status: categories.length ? "analyzed" : "limited",
    },
    {
      purpose: "Check whether stated positions differ from sampled communication.",
      result: hasEvidence ? counts(contradictions, "possible tension") + " flagged for human review; zero does not establish consistency." : "No evidence to compare for contradictions.",
      status,
    },
    {
      purpose: "Weigh source reliability, repetition, recency and disagreement.",
      result: hasEvidence ? "Evidence confidence: " + model.overall.label + " (" + model.overall.score + "/100); not behavioral certainty." : "No evidence-backed confidence score available.",
      status,
    },
    {
      purpose: "Describe observable working, thinking and communication styles.",
      result: hasEvidence ? counts(availableThinking, "thinking dimension") + " with source-backed signals; unknowns remain unknown." : "Behavioral hypotheses withheld until sources support them.",
      status,
    },
    {
      purpose: "Relate findings to the selected objective without inventing motives.",
      result: hasEvidence ? "Goal: " + mp.goal + ". Suggestions are hypotheses based on sampled professional language." : "Goal: " + mp.goal + ". Personalized strategies need more evidence.",
      status,
    },
    {
      purpose: "Prepare conversation framing, questions and possible objections.",
      result: hasEvidence ? "Preparation guidance can be formed from available signals; live behavior is unobserved." : "Only general meeting prompts are possible without source evidence.",
      status,
    },
    {
      purpose: "Preserve the Mindprint for review, comparison and print/PDF export.",
      result: format + " report v" + report.version + " uses the saved scan; nothing missing is silently filled in.",
      status: "saved",
    },
  ];
  return {
    name: mp.subject.name,
    depth: mp.depth,
    goal: mp.goal,
    format,
    sourceCount: sources.length,
    evidenceCount,
    sourceTypeCount,
    categoryCount: categories.length,
    modelConfidence: hasEvidence ? model.overall.label : "Not available",
    categories,
    hasLinkedInReference: Boolean(mp.subject.linkedinUrl),
    steps: ANALYSIS_PIPELINE_STAGES.map((title, i) => ({
      number: i + 1, title, ...details[i],
    })),
  };
}

/**
 * Competing Hypotheses Engine.
 *
 * A Claim (model.ts) already carries the evidence for and against one behavioral signal.
 * This module investigates *why* that evidence exists by partitioning it across named,
 * disjoint explanations instead of returning one interpretation. It never declares a winner
 * on a thin margin — ties stay "undetermined" until forensic-interview.ts applies new,
 * post-meeting evidence that breaks them.
 */
import type { EvidenceRecord } from "../types";
import type { Claim } from "../model";
import { scoreClaim, type ConfidenceBreakdown } from "../scoring";

export type ExplanationKind =
  "role_requirement" | "past_experience" | "audience_adaptation" | "preference";

export interface Hypothesis {
  kind: ExplanationKind;
  label: string;
  statement: string;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  confidence: ConfidenceBreakdown;
}

export interface HypothesisSet {
  claimKey: string;
  claimLabel: string;
  hypotheses: Hypothesis[];
  leading: ExplanationKind | "undetermined";
  margin: number;
}

const OFFICIAL_SOURCE_TYPES = new Set([
  "company_bio",
  "meeting_notes",
  "meeting_transcript",
  "profile_export",
]);
const INFORMAL_SOURCE_TYPES = new Set([
  "x_post",
  "linkedin_post",
  "podcast_transcript",
  "video_transcript",
]);
const ROLE_CATEGORIES = new Set(["execution", "leadership", "decision"]);

/** Checked in this order; a record is claimed by the first explanation it matches. "preference" is the catch-all. */
const EXPLANATIONS: {
  kind: ExplanationKind;
  label: string;
  statement: string;
  test: (e: EvidenceRecord) => boolean;
}[] = [
  {
    kind: "role_requirement",
    label: "Role or accountability requirement",
    statement:
      "Concentrated in official/operational contexts tied to the current role rather than informal writing.",
    test: (e) => OFFICIAL_SOURCE_TYPES.has(e.sourceType) || ROLE_CATEGORIES.has(e.category),
  },
  {
    kind: "past_experience",
    label: "Reaction to a prior outcome",
    statement:
      "Recent and dated risk-related language, consistent with a change following a specific event rather than a standing pattern.",
    test: (e) => e.recencyWeight >= 0.8 && e.category === "risk",
  },
  {
    kind: "audience_adaptation",
    label: "Audience-specific framing",
    statement:
      "Appears only in informal, public-facing content, consistent with framing for an audience rather than a stable trait.",
    test: (e) => INFORMAL_SOURCE_TYPES.has(e.sourceType),
  },
  {
    kind: "preference",
    label: "Durable personal preference",
    statement:
      "Recurs outside official or audience-specific contexts, consistent with a standing preference rather than a situational driver.",
    test: () => true,
  },
];

/** The partition is exhaustive: every record lands in exactly one bucket. */
function classify(e: EvidenceRecord): ExplanationKind {
  for (const exp of EXPLANATIONS) if (exp.kind !== "preference" && exp.test(e)) return exp.kind;
  return "preference";
}

/** Score gap below this many confidence points between the top two hypotheses means no leading explanation. */
export const DECISIVE_MARGIN = 15;

/** Partitions a Claim's evidence into competing explanations. Never mutates the claim. */
export function buildHypotheses(claim: Claim): HypothesisSet {
  const support = new Map<ExplanationKind, EvidenceRecord[]>(EXPLANATIONS.map((e) => [e.kind, []]));
  for (const e of claim.evidence) support.get(classify(e))!.push(e);
  const against = new Map<ExplanationKind, EvidenceRecord[]>(EXPLANATIONS.map((e) => [e.kind, []]));
  for (const e of claim.contradicting) against.get(classify(e))!.push(e);

  const hypotheses = EXPLANATIONS.map(({ kind, label, statement }) => {
    const supporting = support.get(kind)!;
    const contradicting = against.get(kind)!;
    return {
      kind,
      label,
      statement,
      supportingEvidenceIds: supporting.map((e) => e.id),
      contradictingEvidenceIds: contradicting.map((e) => e.id),
      confidence: scoreClaim(supporting, contradicting),
    };
  })
    .filter((h) => h.supportingEvidenceIds.length > 0)
    .sort((a, b) => b.confidence.score - a.confidence.score);

  const [top, second] = hypotheses;
  const margin = top ? top.confidence.score - (second?.confidence.score ?? 0) : 0;
  const leading: HypothesisSet["leading"] =
    top && margin >= DECISIVE_MARGIN ? top.kind : "undetermined";

  return { claimKey: claim.key, claimLabel: claim.label, hypotheses, leading, margin };
}

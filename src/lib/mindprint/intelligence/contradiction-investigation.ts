/**
 * Contradiction and Deception-Resistant Analysis.
 *
 * model.ts already flags tension between a stated identity and sampled behavior (Model.contradictions).
 * This module turns each flagged tension into an investigative question instead of an accusation:
 * it runs the Competing Hypotheses Engine on the contradiction's own claim and surfaces the question
 * that would separate the leading explanation from the rest. A discrepancy is a prompt to look closer,
 * never evidence of dishonesty on its own.
 */
import type { Model } from "../model";
import { buildHypotheses, type ExplanationKind, type HypothesisSet } from "./hypothesis-engine";

export interface ContradictionInvestigation {
  stated: string;
  observed: string;
  hypotheses: HypothesisSet;
  discriminatingQuestion: string;
  isAccusation: false;
}

const QUESTION_BY_KIND: Record<ExplanationKind | "undetermined", string> = {
  role_requirement:
    "Does the current role require this behavior regardless of personal preference, and would it persist in a role without that requirement?",
  past_experience:
    "Did a specific, recent event precede this pattern, and would revisiting that event change it?",
  audience_adaptation:
    "Does this pattern hold in less public, less audience-shaped material (internal notes, meeting transcripts) as well as in public content?",
  preference:
    "Does this pattern show up even in settings with no role requirement and no audience to satisfy?",
  undetermined:
    "What additional, less public source would separate a standing preference from a situational response?",
};

/** Purely additive over Model.contradictions — never changes model.ts's own detection or wording. */
export function investigateContradictions(
  contradictions: Model["contradictions"],
): ContradictionInvestigation[] {
  return contradictions.map((c) => {
    const hypotheses = buildHypotheses(c.claim);
    return {
      stated: c.stated,
      observed: c.observed,
      hypotheses,
      isAccusation: false,
      discriminatingQuestion: QUESTION_BY_KIND[hypotheses.leading],
    };
  });
}

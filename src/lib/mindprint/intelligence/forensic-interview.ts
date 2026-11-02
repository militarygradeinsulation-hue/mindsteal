/**
 * Forensic Interview and Validation.
 *
 * Closes the loop on the Competing Hypotheses Engine: generates a question per competing
 * explanation that is designed to discriminate between them, then lets authorized post-meeting
 * evidence (EvidenceRecord.newSinceMeeting — already part of the data model) decide which
 * explanation survived and which should be revised. It never sets a hypothesis to "confirmed"
 * from old evidence alone, and never treats silence (no new evidence supplied) as a test result.
 */
import type { EvidenceRecord } from "../types";
import type { Claim } from "../model";
import { buildHypotheses, type ExplanationKind, type HypothesisSet } from "./hypothesis-engine";

export interface InterviewQuestion {
  kind: ExplanationKind;
  targetHypothesis: string;
  question: string;
}

const QUESTION_TEMPLATES: Record<ExplanationKind, string> = {
  role_requirement:
    "If this responsibility moved to someone else tomorrow, would you still track this closely yourself?",
  past_experience: "Has a past situation where this wasn't tracked closely gone wrong before?",
  audience_adaptation:
    "Do you hold the same standard in a private, internal conversation as you show in public content?",
  preference: "Do you do this even on work nobody else will ever review?",
};

/** One question per surviving hypothesis, ranked in the same order as the hypothesis set. */
export function generateDiscriminatingQuestions(set: HypothesisSet): InterviewQuestion[] {
  return set.hypotheses.map((h) => ({
    kind: h.kind,
    targetHypothesis: h.label,
    question: QUESTION_TEMPLATES[h.kind],
  }));
}

export type ValidationOutcome = "no_new_evidence" | "survived" | "revised" | "still_undetermined";

export interface MeetingValidation {
  before: HypothesisSet;
  after: HypothesisSet;
  newEvidenceCount: number;
  outcome: ValidationOutcome;
}

/**
 * Only evidence explicitly flagged newSinceMeeting counts as a test. Re-running old evidence
 * through buildHypotheses would just restate "before" and must never be reported as validation.
 */
export function applyMeetingOutcome(
  claim: Claim,
  meetingEvidence: EvidenceRecord[],
): MeetingValidation {
  const onlyNew = meetingEvidence.filter((e) => e.newSinceMeeting);
  const before = buildHypotheses(claim);
  if (onlyNew.length === 0) {
    return { before, after: before, newEvidenceCount: 0, outcome: "no_new_evidence" };
  }
  const after = buildHypotheses({ ...claim, evidence: [...claim.evidence, ...onlyNew] });
  const outcome: ValidationOutcome =
    before.leading === "undetermined" && after.leading === "undetermined"
      ? "still_undetermined"
      : before.leading === after.leading
        ? "survived"
        : "revised";
  return { before, after, newEvidenceCount: onlyNew.length, outcome };
}

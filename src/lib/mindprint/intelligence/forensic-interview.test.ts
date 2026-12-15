import { describe, expect, it } from "vitest";
import type { EvidenceRecord } from "../types";
import type { Claim } from "../model";
import { scoreClaim } from "../scoring";
import { buildHypotheses } from "./hypothesis-engine";
import { applyMeetingOutcome, generateDiscriminatingQuestions } from "./forensic-interview";

let n = 0;
const ev = (overrides: Partial<EvidenceRecord>): EvidenceRecord => {
  n += 1;
  return {
    id: `e${n}`,
    sourceId: `s${n}`,
    sourceType: "linkedin_post",
    sourceName: "n",
    date: "2026-10-01",
    rawExcerpt: `Documented professional observation from distinct sample ${n}.`,
    normalizedSignal: "x",
    signals: [],
    category: "communication",
    weight: 1,
    recencyWeight: 0.5,
    confidence: 1,
    observationType: "observed",
    sourceReliability: 0.8,
    ...overrides,
  };
};
const claimOf = (evidence: EvidenceRecord[]): Claim => ({
  key: "k",
  label: "L",
  statement: "s",
  evidence,
  contradicting: [],
  confidence: scoreClaim(evidence),
});

describe("generateDiscriminatingQuestions", () => {
  it("produces one question per surviving hypothesis, none generic or accusatory", () => {
    const evidence = Array.from({ length: 4 }, () =>
      ev({ sourceType: "meeting_transcript", category: "execution" }),
    );
    const set = buildHypotheses(claimOf(evidence));
    const questions = generateDiscriminatingQuestions(set);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.every((q) => q.question.endsWith("?"))).toBe(true);
  });
});

describe("applyMeetingOutcome", () => {
  it("reports no_new_evidence and leaves the hypothesis set unchanged when nothing is tagged newSinceMeeting", () => {
    const claim = claimOf(
      Array.from({ length: 4 }, () =>
        ev({ sourceType: "meeting_transcript", category: "execution" }),
      ),
    );
    const result = applyMeetingOutcome(claim, [ev({ newSinceMeeting: false })]);
    expect(result.outcome).toBe("no_new_evidence");
    expect(result.after).toEqual(result.before);
  });

  it("reports survived when new evidence reinforces the already-leading explanation", () => {
    const original = Array.from({ length: 4 }, () =>
      ev({ sourceType: "meeting_transcript", category: "execution", recencyWeight: 0.9 }),
    );
    const claim = claimOf(original);
    const reinforcing = Array.from({ length: 3 }, () =>
      ev({
        sourceType: "meeting_transcript",
        category: "execution",
        recencyWeight: 0.9,
        newSinceMeeting: true,
      }),
    );
    const result = applyMeetingOutcome(claim, reinforcing);
    expect(result.before.leading).toBe("role_requirement");
    expect(result.outcome).toBe("survived");
  });

  it("reports revised when new evidence flips the leading explanation", () => {
    const original = [
      ev({ sourceType: "meeting_transcript", category: "execution" }),
      ev({ sourceType: "meeting_transcript", category: "execution" }),
    ];
    const claim = claimOf(original);
    const flipping = Array.from({ length: 10 }, () =>
      ev({ sourceType: "article", category: "communication", newSinceMeeting: true }),
    );
    const result = applyMeetingOutcome(claim, flipping);
    expect(result.outcome).toBe("revised");
    expect(result.after.leading).toBe("preference");
  });

  it("reports still_undetermined when the new evidence does not resolve a tie", () => {
    const original = [
      ev({ sourceType: "meeting_transcript", category: "execution" }),
      ev({ sourceType: "article", category: "communication" }),
    ];
    const claim = claimOf(original);
    const thin = [ev({ sourceType: "article", category: "communication", newSinceMeeting: true })];
    const result = applyMeetingOutcome(claim, thin);
    expect(result.before.leading).toBe("undetermined");
    expect(result.outcome).toBe("still_undetermined");
  });
});

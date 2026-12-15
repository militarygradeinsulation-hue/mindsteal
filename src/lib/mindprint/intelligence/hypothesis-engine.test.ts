import { describe, expect, it } from "vitest";
import type { EvidenceRecord } from "../types";
import type { Claim } from "../model";
import { scoreClaim } from "../scoring";
import { buildHypotheses } from "./hypothesis-engine";

let n = 0;
const ev = (overrides: Partial<EvidenceRecord>): EvidenceRecord => {
  n += 1;
  return {
    id: `e${n}`,
    sourceId: `s${n}`,
    sourceType: "linkedin_post",
    sourceName: "Post",
    date: "2026-10-01",
    rawExcerpt: `Documented professional observation from distinct sample ${n}.`,
    normalizedSignal: "signal",
    signals: ["comm.data"],
    category: "communication",
    weight: 1,
    recencyWeight: 0.5,
    confidence: 1,
    observationType: "observed",
    sourceReliability: 0.8,
    ...overrides,
  };
};
const claimOf = (evidence: EvidenceRecord[], contradicting: EvidenceRecord[] = []): Claim => ({
  key: "comm.data",
  label: "Data-driven",
  statement: "statement",
  evidence,
  contradicting,
  confidence: scoreClaim(evidence, contradicting),
});

describe("buildHypotheses", () => {
  it("returns undetermined with no evidence", () => {
    const set = buildHypotheses(claimOf([]));
    expect(set.hypotheses).toEqual([]);
    expect(set.leading).toBe("undetermined");
  });

  it("classifies official/operational-context evidence as role_requirement", () => {
    const evidence = Array.from({ length: 6 }, () =>
      ev({ sourceType: "meeting_transcript", category: "execution", recencyWeight: 0.9 }),
    );
    const set = buildHypotheses(claimOf(evidence));
    expect(set.hypotheses[0].kind).toBe("role_requirement");
    expect(set.leading).toBe("role_requirement");
  });

  it("does not let repeated copies of one passage decide an explanation", () => {
    const copies = Array.from({ length: 6 }, () =>
      ev({ sourceType: "meeting_transcript", category: "execution", recencyWeight: 0.9, rawExcerpt: "We reviewed the delivery schedule before the meeting." }),
    );
    const set = buildHypotheses(claimOf(copies));
    expect(set.hypotheses[0].confidence.evidenceCount).toBe(1);
    expect(set.leading).toBe("undetermined");
  });
  it("classifies recent risk-category evidence as past_experience", () => {
    const evidence = Array.from({ length: 6 }, () =>
      ev({ sourceType: "x_post", category: "risk", recencyWeight: 0.95 }),
    );
    const set = buildHypotheses(claimOf(evidence));
    expect(set.hypotheses[0].kind).toBe("past_experience");
  });

  it("classifies informal-source evidence as audience_adaptation", () => {
    const evidence = Array.from({ length: 6 }, () =>
      ev({ sourceType: "x_post", category: "communication", recencyWeight: 0.3 }),
    );
    const set = buildHypotheses(claimOf(evidence));
    expect(set.hypotheses[0].kind).toBe("audience_adaptation");
  });

  it("falls back to preference when no other explanation claims the evidence", () => {
    const evidence = Array.from({ length: 6 }, () =>
      ev({ sourceType: "article", category: "communication", recencyWeight: 0.3 }),
    );
    const set = buildHypotheses(claimOf(evidence));
    expect(set.hypotheses[0].kind).toBe("preference");
  });

  it("stays undetermined when two explanations are within the decisive margin", () => {
    const roleEvidence = Array.from({ length: 2 }, () =>
      ev({ sourceType: "meeting_transcript", category: "execution" }),
    );
    const preferenceEvidence = Array.from({ length: 2 }, () =>
      ev({ sourceType: "article", category: "communication" }),
    );
    const set = buildHypotheses(claimOf([...roleEvidence, ...preferenceEvidence]));
    expect(set.leading).toBe("undetermined");
  });

  it("never lets one explanation's bucket claim evidence belonging to another", () => {
    const evidence = [
      ev({ sourceType: "meeting_transcript", category: "execution" }),
      ev({ sourceType: "x_post", category: "communication" }),
    ];
    const set = buildHypotheses(claimOf(evidence));
    const allIds = set.hypotheses.flatMap((h) => h.supportingEvidenceIds);
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(allIds.sort()).toEqual(evidence.map((e) => e.id).sort());
  });
});

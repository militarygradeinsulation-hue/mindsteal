import { describe, expect, it } from "vitest";
import type { EvidenceRecord } from "../types";
import type { Claim, Model } from "../model";
import { scoreClaim } from "../scoring";
import { investigateContradictions } from "./contradiction-investigation";

let n = 0;
const ev = (overrides: Partial<EvidenceRecord>): EvidenceRecord => {
  n += 1;
  return {
    id: `e${n}`,
    sourceId: `s${n}`,
    sourceType: "meeting_transcript",
    sourceName: "n",
    date: "2026-10-01",
    rawExcerpt: `Documented professional observation from distinct sample ${n}.`,
    normalizedSignal: "x",
    signals: [],
    category: "execution",
    weight: 1,
    recencyWeight: 0.9,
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

describe("investigateContradictions", () => {
  it("never produces an accusation", () => {
    const contradictions: Model["contradictions"] = [
      {
        stated: "Positions as people-first",
        observed: "70% of content emphasizes metrics.",
        interpretation: "x",
        claim: claimOf([]),
      },
    ];
    expect(investigateContradictions(contradictions)[0].isAccusation).toBe(false);
  });

  it("asks the role-requirement discriminating question when that explanation leads", () => {
    const evidence = Array.from({ length: 6 }, () =>
      ev({ sourceType: "meeting_transcript", category: "execution" }),
    );
    const contradictions: Model["contradictions"] = [
      {
        stated: "Positions as people-first",
        observed: "Emphasizes execution instead.",
        interpretation: "x",
        claim: claimOf(evidence),
      },
    ];
    const [result] = investigateContradictions(contradictions);
    expect(result.hypotheses.leading).toBe("role_requirement");
    expect(result.discriminatingQuestion).toMatch(/require this behavior/);
  });

  it("falls back to the undetermined question with no evidence to investigate", () => {
    const contradictions: Model["contradictions"] = [
      {
        stated: "Positions as data-driven",
        observed: "Mostly narrative.",
        interpretation: "x",
        claim: claimOf([]),
      },
    ];
    const [result] = investigateContradictions(contradictions);
    expect(result.hypotheses.leading).toBe("undetermined");
    expect(result.discriminatingQuestion).toMatch(/less public source/);
  });
});

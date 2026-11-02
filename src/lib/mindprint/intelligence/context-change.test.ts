import { describe, expect, it } from "vitest";
import type { EvidenceRecord } from "../types";
import {
  compareEvidenceGroups,
  detectContextDivergence,
  groupPositionsBySourceType,
  MIN_GROUP_SIZE,
} from "./context-change";

let n = 0;
const ev = (overrides: Partial<EvidenceRecord>): EvidenceRecord => {
  n += 1;
  return {
    id: `e${n}`,
    sourceId: `s${n}`,
    sourceType: "linkedin_post",
    sourceName: "n",
    date: "2026-10-01",
    rawExcerpt: "x",
    normalizedSignal: "x",
    signals: [],
    category: "communication",
    weight: 1,
    recencyWeight: 0.8,
    confidence: 1,
    observationType: "observed",
    sourceReliability: 0.8,
    ...overrides,
  };
};
const DIRECT = { key: "directness", leftKey: "comm.direct", rightKey: "comm.diplomatic" };
const direct = (sourceType: EvidenceRecord["sourceType"]) =>
  ev({ sourceType, signals: ["comm.direct"] });
const diplomatic = (sourceType: EvidenceRecord["sourceType"]) =>
  ev({ sourceType, signals: ["comm.diplomatic"] });

describe("groupPositionsBySourceType", () => {
  it("buckets evidence by source type", () => {
    const groups = groupPositionsBySourceType(
      [direct("linkedin_post"), diplomatic("meeting_transcript")],
      "comm.direct",
      "comm.diplomatic",
    );
    expect(groups.map((g) => g.label).sort()).toEqual(["linkedin_post", "meeting_transcript"]);
  });
});

describe("compareEvidenceGroups", () => {
  it("flags a large position delta with alternative explanations, never a single verdict", () => {
    const a = Array.from({ length: 3 }, () => direct("linkedin_post"));
    const b = Array.from({ length: 3 }, () => diplomatic("meeting_transcript"));
    const [result] = compareEvidenceGroups(a, b, "public", "internal", [DIRECT]);
    expect(result.delta).toBeGreaterThan(0);
    expect(result.alternativeExplanations.length).toBeGreaterThan(1);
  });

  it("returns nothing when either group is too thin to compare", () => {
    const a = Array.from({ length: MIN_GROUP_SIZE - 1 }, () => direct("linkedin_post"));
    const b = Array.from({ length: 5 }, () => diplomatic("meeting_transcript"));
    expect(compareEvidenceGroups(a, b, "public", "internal", [DIRECT])).toEqual([]);
  });

  it("returns nothing when positions do not meaningfully differ", () => {
    const a = Array.from({ length: 3 }, () => direct("linkedin_post"));
    const b = Array.from({ length: 3 }, () => direct("meeting_transcript"));
    expect(compareEvidenceGroups(a, b, "public", "internal", [DIRECT])).toEqual([]);
  });
});

describe("detectContextDivergence", () => {
  it("flags a source type whose position diverges from the overall position", () => {
    const evidence = [
      ...Array.from({ length: 5 }, () => direct("linkedin_post")),
      ...Array.from({ length: 3 }, () => diplomatic("meeting_transcript")),
    ];
    const divergences = detectContextDivergence(evidence, [DIRECT]);
    expect(divergences.some((d) => d.groupB === "meeting_transcript")).toBe(true);
  });

  it("does not flag a source type with too little evidence to compare reliably", () => {
    const evidence = [
      ...Array.from({ length: 5 }, () => direct("linkedin_post")),
      diplomatic("meeting_transcript"),
    ];
    const divergences = detectContextDivergence(evidence, [DIRECT]);
    expect(divergences.some((d) => d.groupB === "meeting_transcript")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { buildModel } from "./model";
import { buildDecisionLab, normalizeDecisionCases, sourceFamilies } from "./decision-evidence-lab";
import type { EvidenceRecord, Mindprint, SourceDocument } from "./types";

const date = "2026-10-30T12:00:00Z";
const doc = (id: string, text: string, url?: string): SourceDocument => ({
  id, text, url, date, name: "Professional interview " + id, type: "article",
  observationType: "observed", reliability: 0.9,
});
const evidence = (id: string, sourceId: string, excerpt: string, signals: string[]): EvidenceRecord => ({
  id, sourceId, rawExcerpt: excerpt, signals, date,
  sourceName: "Source " + sourceId, sourceType: "article",
  normalizedSignal: "professional language", category: "decision",
  confidence: 0.8, sourceReliability: 0.9, weight: 1,
  observationType: "observed", recencyWeight: 1,
});
const person = (sources: SourceDocument[], rows: EvidenceRecord[]): Mindprint => ({
  id: "subject-1", subject: { name: "Fictional Person", role: "Owner", company: "Fictional Company", headline: "Operator" },
  sources, evidence: rows, createdAt: date, updatedAt: date,
  depth: "Full Intelligence", goal: "Understand", demo: true,
  favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
  snapshots: [], crmStatus: "not_synced",
});

describe("Decision and Evidence Lab", () => {
  it("does not generate claims about an empty subject", () => {
    const p = person([], []);
    const result = buildDecisionLab(p, buildModel(p));
    expect(result.audit).toMatchObject({
      sourceCount: 0, uniquePassages: 0, documentedDecisions: 0, outcomeRecorded: 0,
    });
    expect(result.challenges.every(x => x.status === "unsupported")).toBe(true);
    expect(result.informationGaps.some(x => x.id === "counterexample")).toBe(true);
  });

  it("treats copied passages across different publication hosts as a single source family", () => {
    const quote = "We reviewed the rollout requirements and measured the result before scaling.";
    const sources = [
      doc("a", quote, "https://example.com/one"),
      doc("b", quote, "https://mirror.example.org/two"),
      doc("c", "A different original interview", "https://other.net/three"),
    ];
    const e = [
      evidence("e1", "a", quote, ["trust.evidence"]),
      evidence("e2", "b", quote, ["trust.evidence"]),
    ];
    const families = sourceFamilies(sources, e);
    expect(families).toHaveLength(2);
    expect(families.some(x => x.sourceIds.includes("a") && x.sourceIds.includes("b") && x.duplicates === 1)).toBe(true);
    const p = person(sources, e);
    const lab = buildDecisionLab(p, buildModel(p));
    expect(lab.audit.copiedPassages).toBe(1);
  });

  it("keeps separate original source texts without false deduplication", () => {
    const sources = [
      doc("a", "Original content A", "https://example.com/one"),
      doc("b", "Original content B", "https://different.org/two"),
    ];
    expect(sourceFamilies(sources, []).length).toBe(2);
  });

  it("validates a recorded decision as user provided unless a source URL is supplied", () => {
    const r = normalizeDecisionCases([{
      id: "case_one", title: "Choose operations system", date: "2026-10-15",
      situation: "Our team needed a system", alternatives: "Build or buy",
      decision: "Run a pilot", reason: "Wanted measurable operations evidence", constraints: "Budget",
      outcome: "", evidenceUrl: "", sourceStatus: "documented",
      createdAt: date, updatedAt: date,
    }]);
    expect(r).toHaveLength(1);
    expect(r[0].sourceStatus).toBe("user_provided");
    const p = person([], []);
    p.decisionCases = r;
    const lab = buildDecisionLab(p, buildModel(p));
    expect(lab.audit.documentedDecisions).toBe(1);
    expect(lab.audit.outcomeRecorded).toBe(0);
    expect(lab.audit.decisionWithAlternatives).toBe(1);
    expect(lab.challenges.every(x => x.status === "decision_examples_available")).toBe(true);
  });

  it("rejects unknown IDs, empty choices and duplicate IDs", () => {
    const r = normalizeDecisionCases([
      { id: "no", title: "x", decision: "y" },
      { id: "one_123", title: " ", decision: "z" },
      { id: "one_123", title: "Yes", decision: "Proceed" },
      { id: "one_123", title: "Duplicate", decision: "Proceed" },
      null,
    ]);
    expect(r.map(x => x.title)).toEqual(["Yes"]);
  });

  it("does not associate a stated professional preference with verified causation", () => {
    const p = person([doc("a", "We prefer evidence when reviewing project decisions.", "https://example.com")], [
      evidence("e1", "a", "We prefer evidence when reviewing project decisions.", ["trust.evidence"]),
    ]);
    const lab = buildDecisionLab(p, buildModel(p));
    expect(lab.challenges.find(x => x.id === "measurement")?.status).toBe("communication_only");
    expect(lab.contextWarnings.some(x => x.includes("not causal"))).toBe(true);
  });
});

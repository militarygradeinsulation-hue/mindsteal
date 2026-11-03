import { describe, expect, it } from "vitest";
import { buildPersonaBrief, subjectRoleplayInstructions } from "./persona-chat";
import type { Mindprint, EvidenceRecord } from "./types";
import { readFileSync } from "node:fs";

const evidence = (id: string, observationType: EvidenceRecord["observationType"], excerpt: string): EvidenceRecord => ({
  id, sourceId: "source-" + id, sourceType: "podcast_transcript", sourceName: "Professional interview",
  sourceUrl: "https://example.com/" + id, date: "2026-10-01", rawExcerpt: excerpt,
  normalizedSignal: "", signals: [], category: "decision", weight: 1, recencyWeight: 1,
  confidence: 70, observationType, sourceReliability: 0.8,
});

const sample = (): Mindprint => ({
  id: "person-1", subject: { name: "Jane Example", role: "Operations Director", headline: "", company: "Example Co." },
  goal: "Understand", depth: "Full Intelligence", createdAt: "2026-10-01", updatedAt: "2026-10-01",
  sources: [], evidence: [
    evidence("a", "observed", "We measure the outcome before scaling any operation."),
    evidence("b", "inferred", "Jane secretly feels afraid of change."),
  ], demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
  snapshots: [], crmStatus: "not_synced",
  dossier: {
    generatedAt: "2026-10-01", summary: "Experienced operations leader", location: "",
    education: [], career: [], businesses: [], links: [], topics: [], mbti: null,
    psychology: { overview: "", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
    sources: [], searchedPages: 1,
    mindset: {
      coreBeliefs: ["Measure the impact"], mentalModels: ["Pilot before scaling"],
      valuesHierarchy: ["Accountability"], vocabulary: ["pilot", "outcome"],
      communicationRules: ["Short direct sentences"], decisionHeuristics: ["Request a small test"],
      persuadedBy: ["Operational metrics"], turnedOffBy: ["Vague projections"],
    },
  },
});

describe("source-grounded person conversation mode", () => {
  it("builds a professional voice with decision, language, values and persuasion cues", () => {
    const brief = buildPersonaBrief(sample(), "Would you scale our operation?");
    expect(brief.communication).toContain("Short direct sentences");
    expect(brief.decisionRules).toContain("Request a small test");
    expect(brief.values).toContain("Accountability");
    expect(brief.persuasion).toContain("Operational metrics");
    expect(brief.friction).toContain("Vague projections");
    expect(brief.relevantStatements[0].source).toBe("Professional interview");
    expect(brief.sourceCoverage).toBe(1);
  });
  it("never uses uncited machine inference as a person's verified quote", () => {
    const brief = buildPersonaBrief(sample(), "How do you feel about change?");
    expect(JSON.stringify(brief)).not.toContain("Jane secretly");
    expect(brief.relevantStatements).toHaveLength(1);
  });
  it("encourages natural first-person dialogue without repeating identity disclaimers", () => {
    const instructions = subjectRoleplayInstructions("Jane Example", buildPersonaBrief(sample(), "pilot"));
    expect(instructions).toContain("FIRST-PERSON");
    expect(instructions).toContain("Never prepend every turn");
    expect(instructions).toContain("ONE thoughtful follow-up");
    expect(instructions).toContain("Do not say you are literally");
  });
  it("defaults the person panel to subject conversation but keeps the Council as Joseph", () => {
    const ui = readFileSync(new URL("../../components/mp/person-assistant.tsx", import.meta.url), "utf8");
    const server = readFileSync(new URL("./chat.server.ts", import.meta.url), "utf8");
    expect(ui).toContain('allowSubjectLens && !defaultCouncil ? "subject" : "joseph"');
    expect(ui).toContain("Mindprint AI simulation based on saved professional evidence");
    expect(ui).toContain("Talk as person");
    expect(server).toContain('mindset === "subject" && !councilActive');
    expect(server).toContain("subjectPersonaBrief(mindprintId, question)");
  });
});

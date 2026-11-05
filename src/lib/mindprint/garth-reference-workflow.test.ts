import { describe, expect, it } from "vitest";
import { SEED_STATE } from "./seed";
import { addReportVersion, regenerateReport } from "./reports";
import { mergeResearchSources } from "./source-refresh";
import { extractEvidence } from "./extract";
import { buildModel } from "./model";
import { analysisPipelineSummary } from "./analysis-pipeline";
import { buildDecisionLab } from "./decision-evidence-lab";
import type { AppState, Mindprint, SourceDocument, SourceType } from "./types";

/**
 * Garth-style regression: 9 owner-supplied text records are saved first,
 * one attributed independent page is added later, and two Intel versions
 * preserve the same material. No fake API response, provider claim or
 * hard-coded confidence score is substituted for source evidence.
 */
const created = "2026-10-27T14:22:12.000Z";
const researched = "2026-11-03T22:48:04.000Z";
const profileUrl = "https://www.linkedin.com/in/sample-executive";
const snippets: Array<[SourceType, string, string | undefined]> = [
  ["linkedin_manual", "I co-founded a business database, where our team focused on data integrity and customer outcomes.", profileUrl],
  ["linkedin_post", "Our product team measures business results and works collaboratively with clients to refine strategy.", undefined],
  ["linkedin_post", "I was invited to speak at an alumni event about lessons learned from building and selling a startup.", undefined],
  ["linkedin_post", "We licensed our business datasets and conducted a review of operational risks and customer needs.", undefined],
  ["website", "An executive profile describes leading sales, partnerships and customer support through multiple ventures.", "https://publisher-one.example/executive"],
  ["company_bio", "An alumni biography records a bachelor's degree and describes the speaker's employment history.", "https://academy.example/alumni/speaker"],
  ["podcast_transcript", "The interview discusses how founders approached product decisions, team structure and operational challenges.", "https://podcast.example/episode"],
  ["article", "A historical article describes company growth, customer acquisition and the team's strategic planning.", "https://publisher-two.example/interview"],
  ["article", "A founder interview discusses a failed launch, lessons from customer feedback and subsequent business decisions.", "https://publisher-three.example/interview"],
];
const makeSource = ([type, text, url]: (typeof snippets)[number], i: number): SourceDocument => ({
  id: "manual-" + i, type, name: "Saved user-provided source " + i, url, date: created,
  text, observationType: "user_provided", reliability: 0.7,
});
const initial = snippets.map(makeSource);
const observed: SourceDocument = {
  id: "web-verification", type: "website", name: "Linked profile interview",
  url: "https://independent.example/people/sample-executive", date: researched,
  text: "In the interview the founder described choosing member trust over punishment and contacting people personally when rules were violated. Our team used data and customer feedback to change this operational process.",
  observationType: "observed", reliability: 0.75,
};
const makePerson = (): Mindprint => ({
  id: "regression-person", subject: {
    name: "Sample Executive", role: "Executive", headline: "Business leader",
    company: "Example Data", linkedinUrl: profileUrl,
  },
  sources: [...initial], evidence: extractEvidence(initial),
  goal: "Understand", depth: "Full Intelligence", createdAt: created, updatedAt: created,
  demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
  snapshots: [], crmStatus: "not_synced",
});

describe("Garth-style multi-stage complete evidence workflow", () => {
  it("preserves nine manual sources, adds an independent tenth and keeps original provenance", () => {
    const mp = makePerson();
    const merged = mergeResearchSources(mp.sources, mp.evidence, [observed]);
    expect(mp.sources).toHaveLength(9);
    expect(merged.added).toBe(1);
    expect(merged.sources).toHaveLength(10);
    expect(merged.sources.filter(s => s.observationType === "user_provided")).toHaveLength(9);
    expect(merged.sources.filter(s => s.observationType === "observed")).toHaveLength(1);
    expect(merged.evidence.length).toBeGreaterThanOrEqual(mp.evidence.length);
    expect(merged.evidence.some(e => e.sourceId === observed.id)).toBe(true);
    expect(new Set(merged.sources.map(s => s.id)).size).toBe(10);
    expect(mergeResearchSources(merged.sources, merged.evidence, [observed]).sources).toEqual(merged.sources);
  });

  it("preserves all ten sources through Intel report versions, regeneration and analysis", () => {
    const mp = makePerson();
    const merged = mergeResearchSources(mp.sources, mp.evidence, [observed]);
    const researchedMp = { ...mp, sources: merged.sources, evidence: merged.evidence, updatedAt: researched };
    const model = buildModel(researchedMp);
    let state: AppState = { ...SEED_STATE, mindprints: [researchedMp], reports: [] };
    state = addReportVersion(state, {
      id: "garth-style-v1", mindprintId: mp.id, format: "intel",
      now: "2026-11-03T22:48:17.000Z", overall: model.overall.score, evidenceCount: model.evidenceCount,
    });
    state = addReportVersion(state, {
      id: "garth-style-v2", mindprintId: mp.id, format: "intel",
      now: "2026-11-05T00:17:37.000Z", overall: model.overall.score, evidenceCount: model.evidenceCount,
    });
    expect(state.reports.map(r => r.version)).toEqual([2, 1]);
    const regenerated = regenerateReport(state, "garth-style-v2", "2026-11-05T01:00:00Z", "snapshot-1");
    const saved = regenerated.mindprints[0];
    expect(saved.sources).toEqual(researchedMp.sources);
    expect(saved.evidence.length).toBeGreaterThanOrEqual(researchedMp.evidence.length);
    expect(regenerated.reports.find(r => r.id === "garth-style-v1")?.version).toBe(1);
    expect(regenerated.reports.find(r => r.id === "garth-style-v2")?.version).toBe(3);
    expect(analysisPipelineSummary(saved, buildModel(saved), { format: "intel", version: 3 }).steps).toHaveLength(10);
    const lab = buildDecisionLab(saved, buildModel(saved));
    expect(lab.audit.sourceCount).toBe(10);
    expect(lab.sourceFamilies.length).toBeGreaterThan(1);
    expect(lab.audit.documentedDecisions).toBe(0);
  });
});

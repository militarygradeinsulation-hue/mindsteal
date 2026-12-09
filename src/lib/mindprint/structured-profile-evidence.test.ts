import { describe, expect, it } from "vitest";
import { extractEvidence, splitSentences, structuredProfessionalPassages, withRecoveredEvidence } from "./extract";
import { buildModel } from "./model";
import { buildNeuralPathData } from "./brain-network/from-thinking-graph";
import { isAttributedSpeech } from "./facts-only";
import type { Mindprint, SourceDocument } from "./types";

const body = [
  "# Example Person", "", "- **Data build**: 2026-12-08", "", "## About", "",
  "we specialize in maximizing roi for our clients.our sweet spot for high-quality project delivery is complex renovations. in 2022, she became the sole owner of the firm. she managed coordination between the design and construction teams.",
  "", "## Contact details", "", "- [LinkedIn](https://www.linkedin.com/in/example-person)", "", "## Employment History", "",
  "### Example Design", "", "- **Description**: founding principal, project architect and educational coordinator. managed all aspects of client and project coordination.",
  "- **Description**: Architecture workshops for fifth graders.", "", "## Skills", "", "architecture, engineering, planning",
].join("\n");
const src: SourceDocument = { id: "source", name: "Public LinkedIn profile", type: "linkedin_manual", url: "https://www.linkedin.com/in/example-person", text: body, observationType: "observed", reliability: .8, date: "2026-12-08" };
const mp = { id: "one", demo: false, subject: { name: "Example Person", linkedinUrl: src.url, role: "Owner", company: "Example Design" }, sources: [src], evidence: [] } as unknown as Mindprint;
describe("structured profile evidence recovery", () => {
  it("splits lowercase prose and preserves actual quoted spans", () => {
    expect(splitSentences("We manage projects. we deliver results.")).toHaveLength(2);
    const passages = structuredProfessionalPassages(body);
    expect(passages.length).toBeGreaterThanOrEqual(5);
    expect(passages.every(p => body.includes(p))).toBe(true);
    expect(passages.some(p => p.includes("maximizing roi"))).toBe(true);
    expect(passages.some(p => p.includes("became the sole owner"))).toBe(true);
    expect(passages.some(p => p.includes("Architecture workshops"))).toBe(false);
  });
  it("recovers a previously empty report without assigning behavior to a compiled profile", () => {
    const recovered = withRecoveredEvidence(mp);
    expect(recovered.evidence.length).toBeGreaterThanOrEqual(5);
    expect(recovered.evidence.every(e => e.signals.length === 1 && e.signals[0] === "fact.professional")).toBe(true);
    expect(mp.evidence).toHaveLength(0);
    expect(isAttributedSpeech(src, mp)).toBe(false);
    expect(extractEvidence([src]).some(e => e.signals.includes("proof.technical"))).toBe(false);
  });
  it("maps each recovered professional passage into an actual clickable node with source links", () => {
    const recovered = withRecoveredEvidence(mp);
    const graph = buildNeuralPathData(recovered, buildModel(recovered));
    const work = graph.profile.nodes.filter(n => n.category === "Documented work");
    expect(work.length).toBeGreaterThanOrEqual(5);
    expect(work.every(n => graph.evidence.details[n.id].citations.every(c => body.includes(c.excerpt)))).toBe(true);
    expect(graph.contextualLinks).toBeGreaterThan(0);
    expect(graph.countedLinks).toBe(0);
    expect(graph.profile.nodes.filter(n => n.category === "How they think")).toHaveLength(0);
    expect(graph.evidence.details[work[0].id].confidence).toBeNull();
  });
  it("includes distinct work passages from ordinary articles and verifies saved graph quotes", () => {
    const sentences = [
      "She managed the delivery of integrated software systems for business customers.",
      "She coordinated project development and construction administration across teams.",
      "She established a process to deliver measurable operational improvements.",
      "She implemented a platform to improve customer onboarding and workflow.",
    ];
    const article: SourceDocument = { ...src, id: "article", type: "article",
      name: "Professional biography", url: "https://example.com/biography", text: sentences.join(" ") };
    const profile = { ...mp, sources: [article], researchGraph: { engine: "local" as const, pages: 1, facts: [
      { kind: "process" as const, quote: sentences[1], sourceUrl: article.url!, sourceTitle: article.name, basis: "source_quote" as const },
      { kind: "process" as const, quote: "She invented a completely unsupported workflow.", sourceUrl: article.url!, sourceTitle: article.name, basis: "source_quote" as const },
    ] } };
    const graph = buildNeuralPathData(profile, buildModel(profile));
    const work = graph.profile.nodes.filter(n => n.category === "Documented work");
    expect(work.length).toBeGreaterThanOrEqual(3);
    expect(work.every(n => graph.evidence.details[n.id].citations.every(c => article.text.includes(c.excerpt)))).toBe(true);
    expect(new Set(work.map(n => graph.evidence.details[n.id].citations[0].excerpt)).size).toBe(work.length);
    expect(graph.contextualLinks).toBeGreaterThan(0);
    expect(work.some(n => n.connections.length > 0)).toBe(true);
    expect(work.some(n => n.description.includes("completely unsupported"))).toBe(false);
  });
  it("does not accept a profile with a mismatched identity", () => {
    expect(withRecoveredEvidence({ ...mp, sources: [{ ...src, url: "https://www.linkedin.com/in/someone-else" }] }).evidence).toEqual([]);
  });
});

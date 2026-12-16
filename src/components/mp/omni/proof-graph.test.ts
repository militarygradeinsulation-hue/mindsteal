import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProofGraph } from "./proof-graph";
import { provenanceGraph } from "@/lib/mindprint/provenance";
import { sampleProfile, secondDecision } from "../../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint } from "@/lib/mindprint/types";

const base = sampleProfile as unknown as Mindprint;
const cite = { text: secondDecision, sourceUrl: "https://example.org/operations" };
const inf = { category: "decision", claim: "Changes plans when costs exceed budget", probability: 70, reasoning: "", chain: [], supporting: [cite], contradicting: [], wouldChangeIf: "", basis: "direct" as const, prediction: "Asks how the plan fits the budget" };

describe("Proof graph view", () => {
  it("renders each claim next to its verbatim quote and source", () => {
    const graph = provenanceGraph({ ...base, dossier: { ...base.dossier!, inferences: [inf] } } as Mindprint)!;
    const html = renderToStaticMarkup(createElement(ProofGraph, { graph, name: "the subject" }));
    expect(html).toContain(inf.claim);
    expect(html).toContain(secondDecision);
    expect(html).toContain("example.org");
    expect(html).toContain("H-01");
  });
});

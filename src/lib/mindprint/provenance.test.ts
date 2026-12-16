import { describe, expect, it } from "vitest";
import { provenanceGraph } from "./provenance";
import { hypothesisKey } from "./learning";
import { withInteraction } from "./interaction-log";
import { sampleProfile, secondDecision } from "../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint } from "./types";

const base = sampleProfile as unknown as Mindprint;
const cite = { text: secondDecision, sourceUrl: "https://example.org/operations" };
const inf = (claim: string, supporting = [cite]) => ({ category: "decision", claim, probability: 70, reasoning: "", chain: [], supporting, contradicting: [], wouldChangeIf: "", basis: "direct" as const });
const mk = (inferences: ReturnType<typeof inf>[]) => ({ ...base, dossier: { ...base.dossier!, inferences } }) as Mindprint;

describe("Omni View proof graph", () => {
  it("binds every claim to a verbatim quote and its saved source", () => {
    const g = provenanceGraph(mk([inf("Changes plans when costs exceed budget"), inf("Checks supply costs against the planned budget")]))!;
    expect(g.claims).toHaveLength(2);
    expect(g.quotes).toHaveLength(1);
    expect(g.sources).toEqual([expect.objectContaining({ host: "example.org", quotes: 1 })]);
    for (const c of g.claims) for (const id of c.quoteIds) {
      const q = g.quotes.find(x => x.id === id)!;
      expect(secondDecision).toContain(q.text);
      expect(g.sources.some(s => s.id === q.sourceId)).toBe(true);
    }
  });
  it("never shows a claim whose quote is not in a saved source", () => {
    const invented = { text: "A sentence that appears in no saved source and was invented by the model.", sourceUrl: "https://example.org/operations" };
    const elsewhere = { text: secondDecision, sourceUrl: "https://unknown.example.net/page" };
    expect(provenanceGraph(mk([inf("Uncited claim", [invented]), inf("Wrong source", [elsewhere])]))).toBeNull();
    expect(provenanceGraph({ ...base, dossier: undefined } as Mindprint)).toBeNull();
  });
  it("carries the learning loop for each hypothesis", () => {
    const f = inf("Changes plans when costs exceed budget");
    const mp = withInteraction(mk([f]), { tool: "voice", kind: "tried", text: "Here is the budget impact first", hypothesisKeys: [hypothesisKey(f)] });
    expect(provenanceGraph(mp)!.claims[0].loop.tried).toBe(1);
  });
});

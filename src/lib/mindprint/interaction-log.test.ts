import { describe, expect, it } from "vitest";
import { hypothesisKey } from "./learning";
import { learnedLines, loopStats, priorResult, triedForPrompt, withInteraction, withInteractionResult, withoutInteraction } from "./interaction-log";
import type { Inference } from "./dossier";
import type { Mindprint } from "./types";

const f: Inference = { category: "Decision style", claim: "Wants a one-lane pilot before any rollout", probability: 74, reasoning: "", chain: [], supporting: [], contradicting: [], wouldChangeIf: "", basis: "direct" };
const base = () => ({ id: "m", sources: [], evidence: [], predictionOutcomes: [], dossier: { inferences: [f] } } as unknown as Mindprint);
const t0 = new Date("2026-12-15T10:00:00Z"), later = (min: number) => new Date(t0.getTime() + min * 60_000);

describe("interaction log", () => {
  it("logs lines, dedupes repeat clicks and keeps tools apart", () => {
    let m = withInteraction(base(), { tool: "messages", kind: "sent", text: "Lane 4 loses $41K a week." }, t0);
    m = withInteraction(m, { tool: "messages", kind: "sent", text: "Lane 4 loses $41K a week." }, later(0.5));
    m = withInteraction(m, { tool: "voice", kind: "tried", text: "Lane 4 loses $41K a week." }, later(0.6));
    expect(m.interactions).toHaveLength(2);
    expect(withInteraction(m, { tool: "voice", kind: "tried", text: "  " }, later(1))).toBe(m);
  });
  it("a logged result re-scores the hypotheses the line relied on, once", () => {
    const key = hypothesisKey(f);
    let m = withInteraction(base(), { tool: "prep", kind: "sent", text: "One lane, 30 days, measured in cost per load.", hypothesisKeys: [key] }, t0);
    const id = m.interactions![0].id;
    m = withInteractionResult(m, id, "landed", later(5));
    expect(m.predictionOutcomes).toHaveLength(1);
    expect(m.predictionOutcomes![0]).toMatchObject({ key, result: "confirmed" });
    expect(withInteractionResult(m, id, "landed", later(6))).toBe(m);
    m = withInteractionResult(m, id, "missed", later(7));
    expect(m.predictionOutcomes).toHaveLength(1);
    expect(m.interactions![0].result).toBe("missed");
    m = withInteraction(m, { tool: "lab", kind: "outcome", text: "Asked for the rollback first", result: "missed", hypothesisKeys: [key] }, later(9));
    expect(m.predictionOutcomes![1]).toMatchObject({ result: "refuted" });
    expect(withInteraction(m, { tool: "lab", kind: "outcome", text: "x unclear", result: "unclear", hypothesisKeys: [key] }, later(12)).predictionOutcomes).toHaveLength(2);
  });
  it("finds earlier results for similar lines and feeds prompts", () => {
    let m = withInteraction(base(), { tool: "messages", kind: "sent", text: "Our platform transforms your operations end to end", result: "missed" }, t0);
    m = withInteraction(m, { tool: "prep", kind: "sent", text: "Lane four pilot measured in cost per load", result: "landed" }, later(2));
    m = withInteraction(m, { tool: "voice", kind: "tried", text: "Thinking about doors seven and eight" }, later(3));
    expect(learnedLines(m).missed[0].text).toMatch(/platform/);
    expect(priorResult(m, "The platform transforms operations end to end for you")?.result).toBe("missed");
    expect(priorResult(m, "Totally unrelated sentence about weather patterns")).toBeUndefined();
    const p = triedForPrompt(m);
    expect(p.map(x => x.tool)).toEqual(["Message Lab", "Meeting Prep", "Omni View Voice"]);
    expect(loopStats(m)).toMatchObject({ total: 3, landed: 1, missed: 1 });
    expect(withoutInteraction(m, m.interactions![0].id).interactions).toHaveLength(2);
  });
});

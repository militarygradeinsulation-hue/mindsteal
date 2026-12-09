import { describe, expect, it } from "vitest";
import { calibrated, calibration, hypothesisKey, learnedView, posterior, scoreInference, withOutcome, withoutLastOutcome, ownerObservationsText, withOwnerObservations } from "./learning";
import type { Inference } from "./dossier";
import type { Mindprint, PredictionOutcome } from "./types";

const inf = (p = 70, extra: Partial<Inference> = {}): Inference => ({ category: "Decision style", claim: "Wants a measured pilot before scaling", probability: p, reasoning: "", chain: [], supporting: [], contradicting: [], wouldChangeIf: "", basis: "triangulated", ...extra });
const mp = (outcomes: PredictionOutcome[] = []) => ({ id: "m", predictionOutcomes: outcomes, sources: [], evidence: [] } as unknown as Mindprint);

describe("learning loop", () => {
  it("updates one hypothesis with each logged outcome", () => {
    expect(posterior(70, []).pct).toBe(70);
    let m = mp();
    m = withOutcome(m, inf(), "confirmed"); m = withOutcome(m, inf(), "confirmed");
    const up = learnedView(inf(), m, calibration([]));
    expect(up.pct).toBeGreaterThan(70); expect(up.decided).toBe(2);
    m = withOutcome(withOutcome(withOutcome(m, inf(), "refuted"), inf(), "refuted"), inf(), "refuted");
    expect(learnedView(inf(), m, calibration([])).pct).toBeLessThan(70);
    expect(withoutLastOutcome(m, hypothesisKey(inf())).predictionOutcomes).toHaveLength(4);
  });
  it("keeps the same key across rebuilds of the same claim", () => {
    expect(hypothesisKey(inf())).toBe(hypothesisKey({ category: "decision style", claim: "Wants a measured pilot, before scaling!" }));
  });
  it("calibrates overconfident bands across profiles", () => {
    const o = (r: PredictionOutcome["result"]): PredictionOutcome => ({ key: "k", category: "Decision style", claim: "c", stated: 75, result: r, at: "2026-12-09" });
    const many = [mp([...Array(10)].map(() => o("confirmed"))), mp([...Array(30)].map(() => o("refuted")))];
    const cal = calibration(many);
    expect(cal.n).toBe(40); expect(cal.bins.find(b => b.lo === 70)!.actual).toBe(25);
    expect(calibrated(75, "Decision style", cal)).toBeLessThan(50);
    expect(calibrated(75, "Other", calibration([]))).toBe(75);
  });
  it("caps role-typical hypotheses", () => {
    expect(scoreInference(inf(90, { individuation: 20 }), 2, 0)).toBe(55);
    expect(scoreInference(inf(90, { individuation: 80 }), 2, 0)).toBe(90);
  });
  it("turns outcomes and notes into a first-party source", () => {
    const m = withOutcome(mp(), inf(), "refuted", "Signed without a pilot.");
    const text = ownerObservationsText(m, [{ text: "Prefers calls before 9am.", createdAt: "2026-12-01T00:00:00Z" }]);
    expect(text).toMatch(/opposite of the prediction/); expect(text).toMatch(/Prefers calls/);
    const withSrc = withOwnerObservations(m, text);
    expect(withSrc.sources.filter(s => s.type === "meeting_notes")).toHaveLength(1);
    expect(withOwnerObservations(withSrc, text).sources).toHaveLength(1);
  });
});

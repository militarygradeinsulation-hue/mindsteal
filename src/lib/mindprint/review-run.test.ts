import { describe, it, expect, vi } from "vitest";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";
import {
  introsCandidate,
  reviewRows,
  verifiedReviewRows,
  reviewPassagesMatch,
  checkFindings,
  runReview,
  stages,
} from "./review-run";
import {
  openTrial,
  closeTrial,
  trialScore,
  calibration,
  withOutcome,
} from "./learning";
import { timeLayout, buildSpatialScene } from "./spatial-investigation";
import {
  defaultSceneFilter,
  buildIntelligenceScene,
} from "./intelligence-view";
import type { Inference } from "./dossier";

const rows = sampleProfile.evidence.slice(0, 2);
const quote = rows[0].rawExcerpt;
const answer = JSON.stringify([
  {
    index: 0,
    quote,
    statement: "Possible constraint",
    question: "What changed?",
  },
]);
const f: Inference = {
  category: "work",
  claim: "Will test",
  prediction: "Asks for a pilot",
  probability: 30,
  basis: "direct",
  supporting: [{ text: quote, sourceUrl: "https://example.org" }],
  contradicting: [],
  wouldChangeIf: "",
  chain: [],
  reasoning: "",
};

describe("staged professional review", () => {
  it("requires the exact quote at its cited index", () => {
    expect(checkFindings(answer, "Analyst", [quote])).toHaveLength(1);
    expect(checkFindings(answer, "Skeptic", ["invented", quote])).toEqual([]);
    expect(checkFindings("broken", "Strategist", [quote])).toEqual([]);
  });
  it("limits excerpts and excludes owner observations", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      ...rows[0],
      sourceId: String(i),
    }));
    const chosen = reviewRows(
      [{ ...rows[1], sourceId: "src_owner_observations" }, ...many],
      "",
    );
    expect(chosen).toHaveLength(18);
    expect(chosen.every((e) => e.sourceId !== "src_owner_observations")).toBe(
      true,
    );
  });
  it("matches only source-bound, nonduplicated passages from the saved profile", () => {
    const verified = verifiedReviewRows(sampleProfile, "expansion");
    expect(verified.length).toBeGreaterThan(0);
    expect(verified.every(e => e.sourceUrl !== "https://incorrect.example/stale-citation")).toBe(true);
    expect(verified.some(e => e.id === "fake")).toBe(false);
    const sourceIds = verified.map(e => e.sourceId);
    const passages = verified.map(e => e.rawExcerpt.slice(0, 650));
    expect(reviewPassagesMatch(sampleProfile, sourceIds, passages)).toBe(true);
    expect(reviewPassagesMatch(sampleProfile, ["missing-source"], [passages[0]])).toBe(false);
    expect(reviewPassagesMatch(sampleProfile, [sourceIds[0]], ["This quote never appeared in the saved source."])).toBe(false);
    expect(reviewPassagesMatch(sampleProfile, [sourceIds[0], sourceIds[0]], [passages[0], passages[0]])).toBe(false);
    expect(reviewPassagesMatch({...sampleProfile, demo: true}, sourceIds, passages)).toBe(false);
  });
  it("passes only checked findings to subsequent stages", async () => {
    const seen: string[] = [];
    const results = await runReview(
      "Review",
      rows,
      new AbortController().signal,
      async (input) => {
        seen.push(input.stage + input.prior.length);
        expect(input.sourceIds).toEqual(rows.map(e => e.sourceId));
        return input.stage === "Skeptic" ? "[]" : answer;
      },
      () => {},
    );
    expect(seen).toEqual(["Analyst0", "Skeptic1", "Strategist1"]);
    expect(results.map((r) => r.stage)).toEqual([stages[0], stages[2]]);
  });
  it("stops early when a finding lacks a citation", async () => {
    const request = vi.fn(async () => "[]");
    await expect(
      runReview(
        "Review",
        rows,
        new AbortController().signal,
        request,
        () => {},
      ),
    ).rejects.toThrow(/traceable/);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("cancels before spending on the next stage", async () => {
    const c = new AbortController();
    const request = vi.fn(async () => {
      c.abort();
      return answer;
    });
    await expect(
      runReview("Review", rows, c.signal, request, () => {}),
    ).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
it("exports only matching professional fields for Ask Intros", () => {
  const url = "https://www.linkedin.com/in/taylor-example";
  const mp = {
    ...sampleProfile,
    subject: { ...sampleProfile.subject, linkedinUrl: url + "?tracker=secret" },
    aboutMe: "private",
  };
  expect(introsCandidate(mp)).toBeNull();
  expect(
    introsCandidate({ ...mp, sources: [{ ...mp.sources[0], url }] }),
  ).toEqual({
    full_name: "Taylor Example",
    company: "Example Works",
    title: "Operations Director",
    profile_url: url,
  });
});
it("assigns sub-50 scores to the correct calibration bin and excludes invalid scores", () => {
  const mp = withOutcome(sampleProfile, f, "refuted");
  const cal = calibration([
    mp,
    withOutcome(sampleProfile, { ...f, probability: NaN }, "confirmed"),
  ]);
  expect(cal.n).toBe(1);
  expect(cal.bins.find((b) => b.n)).toMatchObject({ lo: 30, hi: 40 });
});
it("freezes prospective checks, excludes old feedback and prevents repeat resolution", () => {
  const m = openTrial(
    withOutcome(sampleProfile, f, "confirmed"),
    f,
    "2026-12-01",
  );
  const t = m.forecastTrials![0];
  expect(openTrial(m, f)).toBe(m);
  expect(trialScore([m]).n).toBe(0);
  const closed = closeTrial(m, t.key, t.opened, "refuted", "2026-12-02");
  expect(
    trialScore([closeTrial(closed, t.key, t.opened, "confirmed")]).brier,
  ).toBeCloseTo(0.09);
  expect(trialScore([closeTrial(m, t.key, t.opened, "unclear")]).n).toBe(0);
});
it("orders capture years and keeps all source edges intact", () => {
  const records = buildIntelligenceScene(sampleProfile, []).records;
  const base = buildSpatialScene(records, defaultSceneFilter(), 0, null);
  const { lanes, layout } = timeLayout(base, records);
  expect(lanes.map((l) => l.year)).toEqual([2020, 2024, null]);
  expect(layout.edges).toEqual(base.edges);
  expect(layout.nodes.map((n) => n.id)).toEqual(base.nodes.map((n) => n.id));
});

import { expect, it } from "vitest";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";
import { claim, buildModel } from "./model";
import { factsOnlyMindprint } from "./facts-only";
import { scoreClaim } from "./scoring";
import { investigate, investigationTab, differences } from "./investigation";

const [a, b] = sampleProfile.evidence;
it("penalizes equally represented opposing passages", () => {
  const c = claim(
    [
      { ...a, signals: ["yes"] },
      { ...b, signals: ["no"] },
    ],
    "yes",
    "Test",
    "Test",
    "no",
  );
  expect(c.confidence.contradictionPenalty).toBe(6);
  expect(c.confidence.score).toBeLessThan(scoreClaim([a]).score);
});
it("does not count republished text twice on either side", () => {
  const copies = [
    a,
    { ...a, rawExcerpt: " " + a.rawExcerpt.toUpperCase(), sourceId: "copy" },
  ];
  expect(scoreClaim(copies)).toEqual(scoreClaim([a]));
  expect(scoreClaim([b], copies)).toEqual(scoreClaim([b], [a]));
});
it("links evidence to the actual capture and drops unsupported excerpts", () => {
  const clean = factsOnlyMindprint(sampleProfile);
  expect(clean.evidence.map((e) => e.sourceUrl)).toEqual(
    clean.sources.map((s) => s.url),
  );
  expect(clean.evidence.some((e) => e.id === "fake")).toBe(false);
});
it("grounds every topic in a passage and offers two routes", () => {
  const topics = investigate([
    { ...a, rawExcerpt: "We partnered to manage the rollout risk." },
  ]);
  expect(topics.map((t) => t.label)).toEqual([
    "Change management",
    "Risk",
    "Collaboration",
  ]);
  expect(
    topics.every((t) => t.open !== t.challenge && t.evidence.length === 1),
  ).toBe(true);
  expect(investigate([])).toEqual([]);
});
it("avoids empty comparisons", () => {
  const model = buildModel({ ...sampleProfile, sources: [], evidence: [] });
  expect(differences(model, model)).toEqual([]);
});
it("routes review and learning requests locally", () => {
  expect(investigationTab("Show contradictions")).toBe("Review");
  expect(investigationTab("Show confirmed predictions")).toBe("Outcomes");
});

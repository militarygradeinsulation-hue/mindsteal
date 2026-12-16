import { describe, expect, it } from "vitest";
import { godsEyeArc, godsEyeLab, godsEyeMirror, godsEyePrint, godsEyeTide, godsEyeVoice } from "./godseye-mind";
import { godsEyeBrain, godsEyeLock, godsEyeRehearsal } from "./godseye-brain";
import { buildModel } from "./model";
import { hypothesisKey, withOutcome } from "./learning";
import { withInteraction } from "./interaction-log";
import { sampleProfile, secondDecision } from "../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint } from "./types";

const base = sampleProfile as unknown as Mindprint;
const cite = { text: secondDecision, sourceUrl: "https://example.org/operations" };
const inf = (category: string, claim: string, probability: number) => ({ category, claim, probability, reasoning: "", chain: [], supporting: [cite], contradicting: [], wouldChangeIf: "A budget increase", basis: "direct" as const, prediction: "Asks how the plan fits the budget" });
const withHyp = { ...base, dossier: { ...base.dossier!, inferences: [inf("decision", "Changes plans when costs exceed budget", 72), inf("risk", "Checks supply costs against the planned budget", 66)],
  mindset: { coreBeliefs: [], mentalModels: [], valuesHierarchy: [], vocabulary: ["supply costs"], communicationRules: [], decisionHeuristics: [], persuadedBy: ["budget evidence before scaling"], turnedOffBy: ["vague platform claims"] } } } as Mindprint;

describe("Omni View mind screens", () => {
  it("lab shows every cited hypothesis with its live score and a test", () => {
    const lab = godsEyeLab(withHyp)!;
    expect(lab.h).toHaveLength(2);
    expect(lab.h[0]).toMatchObject({ code: "H-01", p: 72, out: null, test: "Watch for: Asks how the plan fits the budget" });
    expect(lab.h[0].key).toBe(hypothesisKey(withHyp.dossier!.inferences![0]));
    expect(lab.src).toEqual(["example.org"]);
    const scored = withOutcome(withHyp, withHyp.dossier!.inferences![0], "confirmed");
    const after = godsEyeLab(scored)!;
    expect(after.h[0].out).toBe("yes");
    expect(after.h[0].p).toBeGreaterThan(72);
    expect(godsEyeLab({ ...base, dossier: undefined } as Mindprint)).toBeNull();
  });
  it("voice builds the talk track and line rules from hypotheses, mindset and the learning loop", () => {
    const v = godsEyeVoice(withHyp)!;
    expect(v.lines).toHaveLength(2);
    expect(v.lines[0].o[1].keys).toEqual([hypothesisKey(withHyp.dossier!.inferences![0])]);
    expect(v.rules.some(r => r.sign === -1 && r.terms.includes("platform"))).toBe(true);
    const learned = withInteraction(withHyp, { tool: "messages", kind: "sent", text: "Our new dashboard replaces your spreadsheets", result: "missed" });
    const v2 = godsEyeVoice(learned)!;
    expect(v2.learned).toBe(1);
    expect(v2.rules.find(r => r.think === "That missed before.")?.terms).toContain("dashboard");
  });
  it("print and mirror use the cited spectrum, never invented values", () => {
    const model = buildModel(base);
    const pr = godsEyePrint(base, model), mi = godsEyeMirror(model);
    if (pr) {
      expect(pr.dims).toHaveLength(7);
      for (const [i, d] of pr.dims.entries()) expect(d.v).toBe(model.spectrum[i].position);
      expect(pr.calib).toEqual({ conf: 0, total: 0 });
      expect(mi!.dims.map(d => d.known)).toEqual(pr.dims.map(d => d.known));
    } else expect(mi).toBeNull();
  });
  it("tide and arc only use dated records and stay within real years", () => {
    const t = godsEyeTide(base);
    if (t) { expect(t.q.every(q => q.y >= t.y0 && q.y < t.y1 + 1)).toBe(true); expect(t.th).toHaveLength(4); }
    const a = godsEyeArc(base, [], new Date("2026-12-15T00:00:00Z"));
    if (a) { expect(a.rec.every(r => r.y >= a.y0 && r.y <= a.y1 + 1)).toBe(true); expect(a.eras.length).toBeGreaterThan(0); }
    const s = JSON.stringify({ t, a, v: godsEyeVoice(withHyp), l: godsEyeLab(withHyp) });
    expect(s).not.toMatch(/Dana Whitfield|Northline|Keystone 3PL/);
  });
  it("writes a full live payload for the browser check", async () => {
    if (!process.env.GEV_MIND_DUMP) return;
    const { writeFileSync } = await import("node:fs");
    const mp = withHyp, model = buildModel(mp);
    writeFileSync(process.env.GEV_MIND_DUMP, JSON.stringify({ ...godsEyeBrain(mp), lock: godsEyeLock(mp), rehearsal: godsEyeRehearsal(mp), arc: godsEyeArc(mp), print: godsEyePrint(mp, model), lab: godsEyeLab(mp), voice: godsEyeVoice(mp), tide: godsEyeTide(mp), mirror: godsEyeMirror(model), owner: true, name: mp.subject.name, maxYear: 2026, back: "/mindprints/x" }));
  });
});

describe("cited tone appraisals", () => {
  const ops = base.sources.find(x => x.url === "https://example.org/operations")!;
  const lines = ["We stopped the network rollout because it risked two quarters of service for every customer we serve.", "Twenty slides with no cost data is wasted time, and our team stopped reading those vendor decks entirely.", "Our team cut dwell time by twenty two percent this year, and I am proud of every person on that dock."];
  const pub = ["March 3, 2019", "June 9, 2021", "May 1, 2024"];
  const sources = lines.map((t, i) => ({ ...ops, id: "s_t" + i, url: "https://example.org/a/" + i, text: "Published: " + pub[i] + "\n" + t }));
  const tones = (["caution", "frustration", "pride"] as const).map((tone, i) => ({ text: lines[i], sourceUrl: "https://example.org/a/" + i, tone, valence: i === 2 ? 60 : -40, arousal: 70, dominance: 80, target: "event" as const, stance: i === 2 ? "pleased" as const : "displeased" as const, words: lines[i].split(" ").slice(1, 4).join(" ") }));
  const invented = { ...tones[2], text: "A sentence that appears in no saved source and was invented by the model.", sourceUrl: "https://example.org/a/2" };
  const mp = { ...base, sources: [...base.sources, ...sources], dossier: { ...base.dossier!, tones: [...tones, invented] } } as Mindprint;
  it("tide uses cited appraisals with published dates, never uncited quotes", () => {
    const t = godsEyeTide(mp)!;
    expect(t.basis).toBe("appraisal");
    expect(t.q.map(q => Math.floor(q.y))).toEqual([2019, 2021, 2024]);
    expect(t.q.every(q => q.ai)).toBe(true);
    expect(t.q.some(q => q.t.includes("invented"))).toBe(false);
    expect(t.q[0].why).toMatch(/carries caution, displeased about a event|carries caution/);
    expect(t.q[2]).toMatchObject({ v: 60, a: 70, d: 80 });
  });
  it("voice turns disapproval in their own words into a warning rule", () => {
    const v = godsEyeVoice(mp)!;
    expect(v.rules.some(r => r.sign === -1 && r.think.startsWith("I have pushed back on that before"))).toBe(true);
  });
});

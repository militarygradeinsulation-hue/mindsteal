import { describe, expect, it } from "vitest";
import { nodesFor, resolveFocus, type LinkCtx } from "./omni-links";

const node = (id: string, title: string, year = 0) => ({ id, code: id, g: "cortex" as const, p: [0, 0, 0] as [number, number, number], surf: true, region: "pfc", category: "decisions", tag: "", cites: 1, year, conf: null, title, quote: "", read: "" });
const ctx: LinkCtx = {
  brain: { subject: "Example", headline: "", nodes: [node("n1", "Prefers staged pilots before network-wide rollouts", 2021), node("n2", "Measured install numbers every week", 2019), node("n3", "Coached crews", 2019)], links: [], steps: [], path: [], question: "", answer: "", sources: 2, outcomes: 0, minYear: 2015, footer: "" },
  lab: { src: [], h: [
    { code: "H-01", key: "k1", cat: "decisions", short: "Decides from measured results", claim: "Decides from measured install numbers and results", p: 70, out: null, cites: [], test: "" },
    { code: "H-02", key: "k2", cat: "change", short: "Prefers staged pilots", claim: "Prefers staged pilots over network-wide rollouts", p: 60, out: null, cites: [], test: "" },
  ] },
  print: { dims: ["Direct", "Concise", "Formal", "Data", "Concrete", "Decisive", "Team"].map((l, i) => ({ l, r: "Other", v: 30, known: i !== 2, title: l + " title", say: "", avoid: "", ht: "", hears: "", fix: "", yt: "", q: [], cite: "" })), trust: [], calib: { conf: 0, total: 0 } },
  arc: { y0: 2015, y1: 2026, rec: [{ y: 2019.5, c: "dec", code: "R1", t: "Measured install numbers weekly", s: "", conf: 1 }] as never, eras: [], thr: [] },
  tide: { y0: 2015, y1: 2026, basis: "appraisal", q: [], th: [0, 1, 2, 3].map(i => ({ label: "Theme " + i, w: {}, p: "", verdict: "" })) },
  voice: { lines: [], learned: 0, rules: [{ terms: ["pilot"], need: 1, region: "pfc", sign: 1, think: "", w: 5, cite: "H-02", keys: ["k2"] }] },
  rehearsal: { seg: [{ k: "OPEN", opts: [] }, { k: "ASK", opts: [{ id: "a1", short: "Pilot", full: "Start with a two-site pilot", d: [3, 5], r: "g", says: "", cite: "H-02 · 60%" }] }], draft: {}, subjectLine: "", briefName: "", hypotheses: 2, basis: "" },
};

describe("omni links", () => {
  it("a hypothesis lights its records, voice rules, talk-track step and theme", () => {
    const r = resolveFocus({ kind: "hypothesis", key: "k2" }, ctx);
    expect(r.labKey).toBe("k2");
    expect(r.brainHits).toEqual(["n1"]);
    expect(r.voiceRules).toBe(1);
    expect(r.rehearseStep).toBe("ASK");
    expect(r.tideTheme).toBe(1);
    expect(r.chain.map(x => x.screen)).toEqual(["lab", "brain", "tide", "voice", "rehearse"]);
    expect(r.ask).toMatch(/^Explain H-02/);
  });
  it("a brain record finds its hypothesis and year", () => {
    const r = resolveFocus({ kind: "node", id: "n2" }, ctx);
    expect(r.labKey).toBe("k1");
    expect(r.year).toBe(2019);
    expect(r.printDim).toBe(3);
  });
  it("a year lights that year's records", () => {
    const r = resolveFocus({ kind: "year", year: 2019 }, ctx);
    expect(r.brainHits).toEqual(["n2", "n3"]);
    expect(r.labKey).toBe("k1");
  });
  it("a trait keeps its own selection and adds nothing invented", () => {
    const r = resolveFocus({ kind: "trait", i: 6 }, ctx);
    expect(r.printDim).toBe(6);
    expect(resolveFocus({ kind: "node", id: "missing" }, ctx).chain).toEqual([]);
    expect(nodesFor("", ctx.brain)).toEqual([]);
  });
});

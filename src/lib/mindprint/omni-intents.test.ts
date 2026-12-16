import { describe, expect, it } from "vitest";
import { draftText, outcomeOf, quotedLine, routeAnswer, routeOmni, type OmniContext } from "./omni-intents";

const ctx: OmniContext = {
  lab: { src: [], h: [
    { code: "H-01", key: "k1", cat: "decisions", short: "Decides from measured results", claim: "Decides from measured results and install numbers", p: 70, out: null, cites: [], test: "" },
    { code: "H-02", key: "k2", cat: "change", short: "Prefers staged pilots", claim: "Prefers staged pilots over network-wide rollouts", p: 60, out: null, cites: [], test: "" },
  ] },
  tide: { y0: 2018, y1: 2026, basis: "appraisal", q: [], th: [0, 1, 2, 3].map(i => ({ label: "Theme " + i, w: {}, p: "P" + i, verdict: "LANDS" })) },
  arc: { y0: 2010, y1: 2026, rec: [], eras: [], thr: [] },
  print: { dims: ["Direct", "Concise", "Formal", "Data", "Concrete", "Decisive", "Team"].map(l => ({ l, r: "Other", v: 50, known: true, title: l, say: "", avoid: "", ht: "", hears: "", fix: "", yt: "", q: [], cite: "" })), trust: [], calib: { conf: 0, total: 0 } },
};
const screens = (r: ReturnType<typeof routeOmni>) => r.actions.map(a => a.screen);

describe("omni intents", () => {
  it("finds a line to test and a draft", () => {
    expect(quotedLine('How would they take "We cut install time 18% in one quarter"?')).toBe("We cut install time 18% in one quarter");
    expect(quotedLine("test: we can start next week")).toBe("we can start next week");
    expect(quotedLine("How do they decide?")).toBeNull();
    expect(draftText("draft: Hi Sam, here is the plan for the pilot at two sites.", "ask")).toMatch(/^Hi Sam/);
    expect(draftText("short line", "talk")).toBeNull();
  });
  it("reads outcomes", () => {
    expect(outcomeOf("It landed")).toBe("landed");
    expect(outcomeOf("that didn't work, they pushed back")).toBe("missed");
    expect(outcomeOf("What do they value?")).toBeUndefined();
  });
  it("talk mode tests every line in Voice and lights the matching hypothesis", () => {
    const r = routeOmni("We want to roll this out across every site at once.", "talk", ctx);
    expect(screens(r)).toEqual(expect.arrayContaining(["voice", "lab", "tide"]));
    expect(r.actions.find(a => a.screen === "voice")?.cmd).toEqual({ kind: "voice-test", text: "We want to roll this out across every site at once." });
    expect(r.actions.find(a => a.screen === "lab")?.cmd).toEqual({ kind: "lab-select", key: "k2" });
    expect(r.actions.find(a => a.screen === "tide")?.cmd).toEqual({ kind: "tide-theme", i: 1 });
  });
  it("ask mode routes questions without testing them as lines", () => {
    const r = routeOmni("How do they make decisions about results in 2021?", "ask", ctx);
    expect(screens(r)).not.toContain("voice");
    expect(screens(r)).toEqual(expect.arrayContaining(["lab", "arc", "print", "brain"]));
    expect(r.actions.find(a => a.screen === "arc")?.cmd).toEqual({ kind: "arc-year", year: 2021 });
    expect(screens(routeOmni("Prep me for a pitch meeting", "ask", ctx))).toContain("rehearse");
    expect(screens(routeOmni("Is this the same person in every source?", "ask", ctx))).toContain("lock");
  });
  it("long talk messages go to Mirror and the opening line to Voice", () => {
    const long = "Thanks for the time last week. " + "We looked at your install numbers and found three places the crews lose hours each day. ".repeat(2);
    const r = routeOmni(long, "talk", ctx);
    expect(r.actions.find(a => a.screen === "mirror")?.cmd).toMatchObject({ kind: "mirror-read" });
    expect(r.actions.find(a => a.screen === "voice")?.cmd).toEqual({ kind: "voice-test", text: "Thanks for the time last week." });
  });
  it("marks outcomes without testing the words as a line", () => {
    const r = routeOmni("It landed", "talk", ctx);
    expect(r.outcome).toBe("landed");
    expect(screens(r)).toEqual(["lab"]);
  });
  it("skips screens with no data and ignores empty text", () => {
    expect(routeOmni("  ", "ask", ctx).actions).toEqual([]);
    expect(screens(routeOmni("What happened in 2021?", "ask", { ...ctx, arc: null, tide: null }))).toEqual([]);
  });
  it("answers light the hypothesis they lean on", () => {
    expect(routeAnswer("They want staged pilots, not network-wide rollouts.", ctx)[0]).toMatchObject({ screen: "lab", cmd: { key: "k2" } });
  });
});

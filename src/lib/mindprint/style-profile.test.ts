import { describe, expect, it } from "vitest";
import { colorFromVoice, styleBrief, styleFromQuotes } from "./style-profile";
import type { BankQuote } from "./omni-coverage";

const q = (text: string, voice = true, i = 0): BankQuote => ({ id: "q" + i + text.length, text, sourceId: "s", host: "example.org", url: "https://example.org/a", name: "Example", voice, signals: [] });
const many = (lines: string[], times = 6) => Array.from({ length: times }).flatMap((_, t) => lines.map((l, i) => q(l, true, t * 10 + i)));

describe("style profile", () => {
  it("reads a results-first, data-driven writer as Dominance / Conscientiousness, task side", () => {
    const p = styleFromQuotes(many([
      "We cut install time 18% in one quarter and we will drive cost down again by Friday.",
      "The data shows a 12% defect rate, therefore we must fix the process now.",
      "Results matter. We need to execute the plan and hit the deadline, no excuses.",
    ]));
    expect(p).not.toBeNull();
    expect(["D", "C"]).toContain(p!.disc.primary);
    expect(p!.leans.TF.score).toBeGreaterThan(0);
    expect(p!.leans.JP.label).toBe("Judging");
    expect(p!.color.hex).toMatch(/^#/);
    expect(p!.leans.TF.evidence[0].host).toBe("example.org");
  });
  it("reads a warm, people-first, exploratory writer as Influence or Steadiness", () => {
    const p = styleFromQuotes(many([
      "I love our team and I'm so grateful for the people who support this community!",
      "Maybe we explore a few options together and see how it feels for everyone.",
      "Our culture is about trust, care and helping each other grow. Let's celebrate that!",
    ]));
    expect(["I", "S"]).toContain(p!.disc.primary);
    expect(p!.leans.TF.score).toBeLessThan(0);
    expect(p!.leans.JP.label).toBe("Perceiving");
    expect(styleBrief(p)).toMatch(/not a personality assessment/);
  });
  it("returns nothing when there is too little of their own voice", () => {
    expect(styleFromQuotes([q("Short line one here."), q("Another one.")])).toBeNull();
    expect(styleFromQuotes(many(["Third-party bio text about the person and their company history over many years of work."], 6).map(x => ({ ...x, voice: false })))).toBeNull();
    expect(styleBrief(null)).toBe("");
  });
});

describe("header color",()=>{
  it("only proposes a hypothesis for a short attributed sample",()=>{
    const text="The data shows a 12% defect rate, therefore we must fix the process now. Results matter. We need to execute the plan and hit the deadline, no excuses.";
    expect(colorFromVoice([q(text)])?.tentative).toBe(true);
    expect(colorFromVoice([q(text,false)])).toBeNull();
    expect(colorFromVoice([q("hello")])).toBeNull();
  });
});

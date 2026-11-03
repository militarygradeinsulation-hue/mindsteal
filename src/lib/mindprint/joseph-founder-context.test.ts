import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { founderContextTopics, josephFounderBrief, FOUNDER_SOURCE } from "./joseph-founder-context";
import { aetherisCompanyBrief } from "./aetheris-company-context";

describe("Joseph founder case-file knowledge", () => {
  it("treats the first-person statement as self-reported and source-identified", () => {
    const brief = josephFounderBrief("How did Joseph become a forensic operator?");
    expect(brief).toContain(FOUNDER_SOURCE);
    expect(brief).toContain("self-reported");
    expect(brief).toContain("Marine");
    expect(brief).toContain("Forensics Operator");
    expect(brief).toContain("Demonstrate -> Diagnose -> Arm -> Operate -> Investigate -> Sustain");
  });
  it("routes product questions to the operator-led Aetheris context", () => {
    const brief = josephFounderBrief("What should we build next in our SaaS platform?");
    expect(founderContextTopics("SaaS product")).toContain("products");
    expect(brief).toContain("business forensics");
    expect(brief).toContain("preserve institutional memory");
    expect(brief).not.toContain("957 duplicate");
  });
  it("respects sensitive personal boundaries in ordinary business context", () => {
    for (const prompt of ["How do we market Aetheris?", "Make a SaaS architecture", "How would Joseph investigate a leak?"]) {
      const brief = josephFounderBrief(prompt);
      expect(brief).not.toMatch(/traumatic brain injury|ptsd|panic attacks|medication|his wife|chronic back pain|falls|disability/i);
    }
  });
  it("distinguishes the founder operator sequence from the website relationship journey", () => {
    const brief = aetherisCompanyBrief("Golden Report forensic methodology", true);
    expect(brief).toContain("Meet -> Investigate -> Fix -> Recover -> Earn the Partnership");
    expect(brief).toContain("Demonstrate -> Diagnose -> Arm -> Operate -> Investigate -> Sustain");
    expect(brief).toContain("Do not confuse them");
  });
  it("is actually injected into Joseph and Council chat but not the simulated subject lens", () => {
    const source = readFileSync(new URL("./chat.server.ts", import.meta.url), "utf8");
    expect(source).toContain('const founderBrief = !subjectMode && (councilActive || mindset === "joseph")');
    expect(source).toContain("${founderBrief}");
  });
});

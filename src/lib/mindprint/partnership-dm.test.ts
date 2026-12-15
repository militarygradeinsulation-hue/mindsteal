import { describe, expect, it } from "vitest";
import { partnershipDM } from "./partnership-dm";
import type { CompetitiveLandscape } from "./types";

const landscape: CompetitiveLandscape = {
  company: "Example Works", status: "complete", researchedAt: "2026-12-15", sourceCount: 3, note: "",
  competitors: ["Alpha Supply", "Beta Freight", "Gamma Ops"].map((name) => ({ name, rationale: "", evidenceUrl: "https://example.org/" + name, evidenceTitle: name })),
};
describe("partnership DM", () => {
  it("names only researched competitors and makes no result claims", () => {
    const text = partnershipDM({ name: "Taylor Example", company: "Example Works" }, landscape);
    expect(text).toMatch(/^Hi Taylor,/);
    expect(text).toContain("Alpha Supply, Beta Freight and Gamma Ops");
    expect(text).not.toMatch(/\b(?:I'm|don't|it's|that's)\b|%|clients like|response rate/i);
  });
  it("stays generic without a known company or competitors", () => {
    const text = partnershipDM({ name: "", company: "Not provided" });
    expect(text).toMatch(/^Hello,/);
    expect(text).toContain("useful for your company?");
    expect(text).not.toContain("I looked at");
  });
});

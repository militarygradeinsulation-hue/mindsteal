import { describe, it, expect } from "vitest";
import { classifyResearchHit, companyAliases } from "./research-attribution";
import { triagePublicSources } from "./auto-source-triage";

const li = "https://www.linkedin.com/in/claytontcwhite";
const body = "In this episode we talk with Clayton White, co-founder of MFR, about how partner programs scale. " + "He explains his approach to building trust with channel partners over many years. ".repeat(4);

describe("autonomous source auto-add", () => {
  it("derives brand aliases from employer strings", () => {
    expect(companyAliases("MFR (mfr.io)")).toEqual(expect.arrayContaining(["MFR", "mfr.io", "mfr"]));
    expect(companyAliases("Acquisition.com")).toContain("Acquisition");
  });
  it("matches a short brand name against the full employer string", () => {
    const doc = classifyResearchHit({ url: "https://pod.example.com/ep42", title: "Episode 42: Scaling partners", markdown: body }, li, "Clayton White", "MFR (mfr.io)");
    expect(doc?.attribution).toBe("name_and_company");
  });
  it("auto-adds a podcast page whose headline omits the person's name", async () => {
    const t = await triagePublicSources({ hits: [{ url: "https://pod.example.com/ep42", title: "Episode 42: Scaling partners", markdown: body }], linkedinUrl: li, name: "Clayton White", company: "MFR (mfr.io)", retrieve: async () => null });
    expect(t.accepted).toHaveLength(1);
  });
  it("still rejects a page naming the person without their employer", async () => {
    const other = body.replace(/MFR/g, "Acme Plumbing");
    const t = await triagePublicSources({ hits: [{ url: "https://x.example.com/a", title: "Episode", markdown: other }], linkedinUrl: li, name: "Clayton White", company: "MFR (mfr.io)", retrieve: async () => null });
    expect(t.accepted).toHaveLength(0);
  });
});

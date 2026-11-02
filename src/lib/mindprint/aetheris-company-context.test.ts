import { describe, expect, it } from "vitest";
import { aetherisCompanyBrief, aetherisContextAreas, AETHERIS_SOURCE } from "./aetheris-company-context";
import { readFileSync } from "node:fs";

describe("Aetheris intelligence context", () => {
  it("loads business and SaaS portfolio context for generic Council questions", () => {
    const brief = aetherisCompanyBrief("How should we sell our SaaS?", true);
    expect(brief).toContain("Aetheris Technology");
    expect(brief).toContain("Mindprint");
    expect(brief).toContain("Golden Report");
    expect(brief).toContain("services");
    expect(brief).toContain(AETHERIS_SOURCE);
  });
  it("treats the company reference as context, not live verification", () => {
    const brief = aetherisCompanyBrief("pricing for my app", true);
    expect(brief).toContain("conflicting");
    expect(brief).toContain("Never treat the reference as a live website scan");
    expect(brief).not.toContain("guaranteed revenue");
  });
  it("selects relevant sections without requiring the Aetheris name", () => {
    expect(aetherisContextAreas("our SaaS subscriber retention")).toContain("portfolio");
    expect(aetherisContextAreas("Golden Report forensic leak")).toContain("method");
    expect(aetherisContextAreas("pricing and go to market")).toContain("business");
  });
  it("does not insert owner business context in unrelated individual scans", () => {
    expect(aetherisCompanyBrief("What did this person actually say?", false)).toBe("");
    expect(aetherisCompanyBrief("My SaaS needs a plan", false)).toContain("Aetheris Technology");
  });
  it("wires the reference to the actual chat endpoint and UI", () => {
    const endpoint = readFileSync(new URL("./chat.server.ts", import.meta.url), "utf8");
    const ui = readFileSync(new URL("../../components/mp/council-workspace.tsx", import.meta.url), "utf8");
    expect(endpoint).toContain("aetherisCompanyBrief(question");
    expect(endpoint).toContain("${aetherisBrief}");
    expect(ui).toContain("Aetheris company context active");
  });
});

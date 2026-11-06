import { describe, expect, it } from "vitest";
import { buildSellToThem } from "../src/lib/mindprint/sell-to-them";
import { buildOrganizationalIntelligence } from "../src/lib/mindprint/organizational-intelligence";
import type { AppState, Mindprint } from "../src/lib/mindprint/types";
import type { Model } from "../src/lib/mindprint/model";

const source = { id: "src1", type: "website" as const, name: "Public bio", date: "2026-10-01", text: "Leads operations and manufacturing workflow", observationType: "observed" as const, reliability: 0.8 };
const evidence = { id: "e1", sourceId: "src1", sourceType: "website" as const, sourceName: "Public bio", date: "2026-10-01", rawExcerpt: "Leads operations and manufacturing workflow", normalizedSignal: "", signals: [], category: "execution" as const, weight: 0.7, recencyWeight: 1, confidence: 65, observationType: "observed" as const, sourceReliability: 0.8 };
const mp: Mindprint = {
  id: "mp1", subject: { name: "Alex Smith", company: "Acme", headline: "Operations leader", role: "COO" },
  goal: "Sell", depth: "Deep Scan", sources: [source], evidence: [evidence],
  createdAt: "", updatedAt: "", demo: false, favorite: false, pinned: false, tags: [],
  stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
};
const model = { synthesis: [], spectrum: [] } as unknown as Model;
const state = {
  settings: { userName: "Joseph Toney", aboutMe: "", workspace: "", role: "Owner", printMode: "dark", onboarded: true },
  memories: [{ id: "m1", mindprintId: "mp1", at: "2026-10-01", ask: "Earlier call", learned: "Prefers a short diagnostic first" }],
  companyWorkspaces: [],
} as Pick<AppState, "settings" | "memories" | "companyWorkspaces">;

describe("Joseph-specific sales intelligence", () => {
  it("uses the current person's memory and never invents a confirmed financial loss", () => {
    const result = buildSellToThem(mp, model, state);
    expect(result.seller).toBe("Joseph Toney");
    expect(result.personMemories).toContain("Prefers a short diagnostic first");
    expect(result.openingProblem).toContain("No company-specific loss is confirmed");
    expect(result.messages).toHaveLength(3);
    expect(result.caveat).toContain("Unverified hypothesis");
  });
  it("does not leak another person's memory", () => {
    const result = buildSellToThem({ ...mp, id: "mp2" }, model, state);
    expect(result.personMemories).toEqual([]);
  });
  it("requires linked report membership before using Golden Report findings", () => {
    const workspaces: AppState["companyWorkspaces"] = [{
      id: "w1", name: "Acme", members: [], actions: [], createdAt: "", updatedAt: "",
      goldenReports: [{ id: "r1", fileName: "report.json", format: "json", version: 1, uploadedAt: "",
        title: "Report", executiveSummary: "", findings: [{ title: "Unbilled work", summary: "Investigate invoicing", verified: true, evidence: ["invoice record"], recommendations: [] }], leaks: [], matchedMindprintIds: ["someone_else"] }],
    }];
    const result = buildSellToThem(mp, model, { ...state, companyWorkspaces: workspaces });
    expect(result.commercialFindings).toHaveLength(0);
  });
  it("labels the four dimensions and keeps insufficient evidence explicit", () => {
    const result = buildOrganizationalIntelligence({ ...mp, evidence: [], sources: [] });
    expect(result.findings).toHaveLength(4);
    expect(result.findings.every(f => f.status === "insufficient_evidence")).toBe(true);
    expect(result.bottlenecks[0].status).toBe("insufficient_evidence");
  });
  it("does not accept orphaned or inferred excerpts as observed evidence", () => {
    const result = buildOrganizationalIntelligence({ ...mp, sources: [], evidence: [evidence] });
    expect(result.findings.every(f => f.evidence.length === 0)).toBe(true);
  });
});

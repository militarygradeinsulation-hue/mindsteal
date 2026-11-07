import { describe, expect, it } from "vitest";
import { resolveDetectiveCompanyUrl } from "./detective-company-url";
import type { CompanyWorkspace } from "./types";

const workspace = (fields: Partial<CompanyWorkspace>): CompanyWorkspace => ({
  id: "company-1", name: "Example", members: [], actions: [],
  createdAt: "2026-01-01", updatedAt: "2026-01-01", ...fields,
});
describe("Detective company URL prefill", () => {
  it("prefers an explicitly saved workspace website", () => {
    expect(resolveDetectiveCompanyUrl(workspace({ website: "https://example.com/about" }))).toBe("https://example.com/");
  });
  it("uses the latest active Golden Report source domain", () => {
    expect(resolveDetectiveCompanyUrl(workspace({ goldenReports: [{
      id: "report", fileName: "report.json", format: "json", version: 1,
      uploadedAt: "2026-11-06", title: "Report", executiveSummary: "",
      findings: [], leaks: [], sourceDomain: "example.org",
    }] }))).toBe("https://example.org/");
  });
  it("does not guess from a company name or LinkedIn URL", () => {
    expect(resolveDetectiveCompanyUrl(workspace({ name: "Example Industries", website: "https://linkedin.com/company/example" }))).toBe("");
  });
});

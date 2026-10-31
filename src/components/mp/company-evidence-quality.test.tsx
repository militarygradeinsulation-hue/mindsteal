import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CompanyEvidenceQuality } from "./company-evidence-quality";
import type { CompanyWorkspace } from "@/lib/mindprint/types";

const at = "2026-01-01T00:00:00.000Z";
const w: CompanyWorkspace = {
  id: "c1", name: "Acme", members: [
    { id: "m1", name: "Ana", role: "CEO", department: "Exec", consentStatus: "authorized", createdAt: at, updatedAt: at },
    { id: "m2", name: "Ben", role: "Ops", department: "Ops", consentStatus: "pending", createdAt: at, updatedAt: at },
  ], actions: [],
  relationships: [
    { id: "l1", fromMemberId: "m1", toMemberId: "m2", type: "handoff", status: "confirmed", createdAt: at, updatedAt: at },
    { id: "l2", fromMemberId: "m2", toMemberId: "m1", type: "collaborates", status: "confirmed", evidence: "Weekly handoff doc", createdAt: at, updatedAt: at },
    { id: "l3", fromMemberId: "m2", toMemberId: "m1", type: "reports_to", status: "confirmed", createdAt: at, updatedAt: at, deletedAt: at },
  ],
  goldenReports: [{ id: "g1", fileName: "golden.pdf", format: "pdf", version: 2, uploadedAt: at, title: "Ops Golden Report", executiveSummary: "", findings: [{ title: "f", summary: "s", verified: true, evidence: [], recommendations: [] }], leaks: [] }],
  createdAt: at, updatedAt: at,
};

describe("CompanyEvidenceQuality", () => {
  it("renders counts, provenance, consent warning and five limitations", () => {
    const html = renderToStaticMarkup(<CompanyEvidenceQuality workspace={w} mindprints={[]} />);
    expect(html).toContain("Golden Reports: 1");
    expect(html).toContain("Confirmed workflow relationships: 2");
    expect(html).toContain("Confirmed links missing evidence notes: 1");
    expect(html).toContain("Authorized evidenced profiles: 0");
    expect(html).toContain("golden.pdf · PDF · v2");
    expect(html).toContain("Consent pending for 1 member(s): Ben");
    expect(html.match(/<ol[^>]*>(.*?)<\/ol>/s)?.[1].match(/<li>/g)).toHaveLength(5);
  });
  it("renders gracefully for an empty workspace", () => {
    const html = renderToStaticMarkup(<CompanyEvidenceQuality workspace={{ ...w, members: [], relationships: undefined, goldenReports: undefined }} mindprints={[]} />);
    expect(html).toContain("No Golden Reports imported.");
    expect(html).not.toContain("Consent pending");
  });
});

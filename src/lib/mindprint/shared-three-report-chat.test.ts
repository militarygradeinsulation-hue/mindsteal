import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SEED_STATE } from "./seed";
import { makeReportShareToken, findShare } from "./report-share-policy";
import type { AppState, Mindprint, ReportVersion } from "./types";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("shared report three-view without private chat", () => {
  it("does not grant access to unrelated profiles or reports", () => {
    const token = makeReportShareToken("owner");
    const person = { id: "person", demo: false, sources: [], evidence: [], subject: { name: "Example Person" } } as unknown as Mindprint;
    const report = { id: "intel-1", mindprintId: "person", format: "intel" } as ReportVersion;
    const state: AppState = {
      ...SEED_STATE, mindprints: [person, { ...person, id: "unrelated" }],
      reports: [report, { ...report, id: "other", mindprintId: "unrelated" }],
      shares: [{ id: "share", reportId: "intel-1", mindprintId: "person", token, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 300000).toISOString() }],
    };
    expect(findShare(state, token)?.report.id).toBe("intel-1");
    expect(findShare(state, token)?.person.id).toBe("person");
    expect(findShare(state, token + "a")).toBeNull();
  });
  it("switches Quick, Full and Intel without fetching any other private report", () => {
    const shared = read("../../routes/shared-intel.$token.tsx");
    const document = read("../../routes/reports.$id.tsx");
    expect(shared).toContain('["quick", "full", "intel"]');
    expect(shared).toContain('format={format}');
    expect(document).toContain('report: { ...report, format }');
    expect(shared).not.toContain("getGateUser");
  });
  it("keeps Quick, Full and Intel selectors visible at the top for both owner and shared reports", () => {
    const shared = read("../../routes/shared-intel.$token.tsx");
    const owner = read("../../routes/reports.$id.tsx");
    expect(shared).toContain('sticky top-0');
    expect(shared).toContain('aria-label="Choose Quick, Full or Intel report"');
    expect(shared).toContain('format={format}');
    expect(owner).toContain('aria-label="Report views"');
    expect(owner).toContain('setOwnerView(view)');
    expect(owner).toContain('format: ownerView');
  });
  it("shared links show only the report without a chat surface", () => {
    const shared = read("../../routes/shared-intel.$token.tsx");
    expect(shared).not.toContain("Ask This Report");
    expect(shared).not.toContain("<ReportChatPanel");
    expect(shared).not.toContain("chatOpen");
    expect(shared).toContain("SharedIntelReport");
  });
  it("denies shared chat at the server boundary even for historical links", () => {
    const server = read("./report-chat.server.ts");
    expect(server).toContain('if (scope === "shared") return response("Shared Mindprint links are report-only.');
  });
});
